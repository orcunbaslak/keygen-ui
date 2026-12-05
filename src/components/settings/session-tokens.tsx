'use client'

import { useCallback, useEffect, useState } from 'react'
import { KeyRound, LogOut, Trash2 } from 'lucide-react'
import { toast } from 'sonner'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { getKeygenApi } from '@/lib/api'
import { useAuth } from '@/lib/auth/context'
import { otherSessionTokens } from '@/lib/auth/sessions'
import { handleCrudError, handleLoadError } from '@/lib/utils/error-handling'
import type { Token } from '@/lib/types/keygen'

const formatDateTime = (iso?: string | null, fallback = '—') =>
  iso ? new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : fallback

/** Every token in the account, paging past Keygen's 100-per-page limit. */
async function listAllTokens(api: ReturnType<typeof getKeygenApi>): Promise<Token[]> {
  const all: Token[] = []
  for (let page = 1; ; page++) {
    const res = await api.tokens.list({ page: { size: 100, number: page } })
    all.push(...(res.data || []))
    if (!res.data || res.data.length < 100) return all
  }
}

/**
 * The account's tokens, with this browser's sign-in marked, revoke for any
 * one, and a way to sign out every other dashboard session at once.
 */
export function SessionTokens() {
  const api = getKeygenApi()
  const { logout } = useAuth()
  const [tokens, setTokens] = useState<Token[]>([])
  const [loading, setLoading] = useState(true)
  // This browser's session token, so it is marked and kept
  const [currentTokenId, setCurrentTokenId] = useState<string | null>(null)
  const [pendingRevoke, setPendingRevoke] = useState<Token | null>(null)
  const [revoking, setRevoking] = useState(false)
  const [signOutOthersOpen, setSignOutOthersOpen] = useState(false)
  const [signingOutOthers, setSigningOutOthers] = useState(false)

  const load = useCallback(async () => {
    try {
      setLoading(true)
      setTokens(await listAllTokens(api))
    } catch (error: unknown) {
      handleLoadError(error, 'tokens')
    } finally {
      setLoading(false)
    }
  }, [api])

  useEffect(() => { load() }, [load])

  useEffect(() => {
    fetch('/api/auth/token')
      .then((r) => r.json())
      .then((body: { tokenId?: string | null }) => setCurrentTokenId(body.tokenId ?? null))
      .catch(() => {}) // without it, sign-out-others stays off
  }, [])

  const otherSessions = otherSessionTokens(tokens, currentTokenId)

  const confirmRevoke = async () => {
    if (!pendingRevoke) return
    try {
      setRevoking(true)
      await api.tokens.revoke(pendingRevoke.id)
      if (pendingRevoke.id === currentTokenId) {
        logout() // this browser's token is gone
        return
      }
      toast.success('Token revoked')
      setPendingRevoke(null)
      await load()
    } catch (error: unknown) {
      handleCrudError(error, 'delete', 'Token', { customMessage: 'Failed to revoke token' })
    } finally {
      setRevoking(false)
    }
  }

  const signOutOtherSessions = async () => {
    setSigningOutOthers(true)
    try {
      // Fresh list: another browser may have signed in since this one loaded
      const targets = otherSessionTokens(await listAllTokens(api), currentTokenId)
      const results = await Promise.allSettled(targets.map((t) => api.tokens.revoke(t.id)))
      const failed = results.filter((r) => r.status === 'rejected').length
      if (failed === 0) toast.success(`Signed out ${targets.length} other session${targets.length === 1 ? '' : 's'}`)
      else toast.error(`${failed} of ${targets.length} sessions could not be signed out`)
      setSignOutOthersOpen(false)
      await load()
    } catch (error: unknown) {
      handleCrudError(error, 'delete', 'Token', { customMessage: 'Failed to sign out other sessions' })
    } finally {
      setSigningOutOthers(false)
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <KeyRound className="h-5 w-5" />
          Sessions and API tokens
        </CardTitle>
        <CardDescription>
          Every dashboard sign-in has its own &ldquo;Keygen UI Session&rdquo; token. Revoking a token
          stops anything still using it immediately.
        </CardDescription>
        {otherSessions.length > 0 && (
          <div>
            <Button variant="outline" size="sm" onClick={() => setSignOutOthersOpen(true)}>
              <LogOut className="mr-1 h-3.5 w-3.5" />
              Sign out other sessions ({otherSessions.length})
            </Button>
          </div>
        )}
      </CardHeader>
      <CardContent className="px-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="pl-6">Name</TableHead>
              <TableHead>Kind</TableHead>
              <TableHead>Created</TableHead>
              <TableHead>Expires</TableHead>
              <TableHead className="w-[70px] pr-6" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              Array.from({ length: 4 }).map((_, i) => (
                <TableRow key={i}>
                  {Array.from({ length: 5 }).map((__, j) => (
                    <TableCell key={j} className={j === 0 ? 'pl-6' : undefined}><Skeleton className="h-4 w-24" /></TableCell>
                  ))}
                </TableRow>
              ))
            ) : tokens.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="py-8 text-center text-muted-foreground">No tokens</TableCell>
              </TableRow>
            ) : (
              tokens.map((token) => (
                <TableRow key={token.id}>
                  <TableCell className="pl-6">
                    {token.attributes.name || <span className="italic text-muted-foreground">Unnamed</span>}
                    {token.id === currentTokenId && (
                      <Badge variant="secondary" className="ml-2">This session</Badge>
                    )}
                  </TableCell>
                  <TableCell><Badge variant="outline">{token.attributes.kind}</Badge></TableCell>
                  <TableCell className="text-muted-foreground">{formatDateTime(token.attributes.created)}</TableCell>
                  <TableCell className="text-muted-foreground">{formatDateTime(token.attributes.expiry, 'Never')}</TableCell>
                  <TableCell className="pr-6">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 w-7 p-0 text-destructive"
                      aria-label={`Revoke ${token.attributes.name || 'token'}`}
                      onClick={() => setPendingRevoke(token)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </CardContent>

      <ConfirmDialog
        open={pendingRevoke !== null}
        onOpenChange={(open) => { if (!open) setPendingRevoke(null) }}
        title="Revoke this token?"
        description={
          pendingRevoke?.id === currentTokenId
            ? 'This is the session you are signed in with: revoking it signs you out here.'
            : `Anything using "${pendingRevoke?.attributes.name || 'this token'}" will stop working immediately. This cannot be undone.`
        }
        confirmLabel="Revoke"
        destructive
        loading={revoking}
        onConfirm={confirmRevoke}
      />

      <ConfirmDialog
        open={signOutOthersOpen}
        onOpenChange={setSignOutOthersOpen}
        title="Sign out other sessions?"
        description="Revokes every dashboard sign-in token except this one: other browsers are signed out at their next request. API tokens are not touched."
        confirmLabel="Sign out others"
        destructive
        loading={signingOutOthers}
        onConfirm={signOutOtherSessions}
      />
    </Card>
  )
}
