'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { CalendarClock, Loader2, RefreshCw } from 'lucide-react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { getKeygenApi } from '@/lib/api'
import { formatDaysLeft, soonestExpiring, type ExpiringLicense } from '@/lib/licenses/expiring'
import { handleCrudError } from '@/lib/utils/error-handling'
import type { License } from '@/lib/types/keygen'

const WINDOW = '30d'
const SHOWN = 8

const formatDate = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : '—'

/** Licenses running out in the next 30 days, soonest first, with Renew. */
export function ExpiringLicenses() {
  const api = getKeygenApi()
  const [items, setItems] = useState<ExpiringLicense[]>([])
  const [total, setTotal] = useState(0)
  const [owners, setOwners] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [renewing, setRenewing] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      const [licenses, users] = await Promise.all([
        // Up to 100 is plenty to find the soonest; the total comes from meta.
        api.licenses.list({ expiresWithin: WINDOW, page: { size: 100, number: 1 } }),
        api.users.list({ limit: 100 }).catch(() => ({ data: [] })),
      ])
      setItems(soonestExpiring(licenses.data || []))
      // Keygen counts paged requests under links.meta
      const links = (licenses as { links?: { meta?: { count?: number } } }).links
      setTotal(links?.meta?.count ?? licenses.meta?.count ?? licenses.data?.length ?? 0)
      setOwners(Object.fromEntries((users.data || []).map((u) => [u.id, u.attributes.email])))
      setFailed(false)
    } catch {
      setFailed(true)
    } finally {
      setLoading(false)
    }
  }, [api.licenses, api.users])

  useEffect(() => { load() }, [load])

  const renew = async (license: License) => {
    setRenewing(license.id)
    try {
      const { data } = await api.licenses.renew(license.id)
      toast.success(`${license.attributes.name || 'License'} renewed`, {
        description: data?.attributes.expiry ? `Now expires ${formatDate(data.attributes.expiry)}` : undefined,
      })
      await load()
    } catch (error: unknown) {
      handleCrudError(error, 'update', 'License', { customMessage: 'Failed to renew license' })
    } finally {
      setRenewing(null)
    }
  }

  const ownerOf = (license: License) => {
    const id = (license.relationships?.owner as { data?: { id?: string } | null } | undefined)?.data?.id
    return id ? owners[id] : undefined
  }

  return (
    <Card className="mx-4 lg:mx-6">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <CalendarClock className="h-4 w-4 text-muted-foreground" />
          Expiring soon
        </CardTitle>
        <CardDescription>
          {loading ? 'Loading…' : total === 0 ? 'No licenses expire in the next 30 days' : `${total} license${total === 1 ? '' : 's'} expire in the next 30 days`}
        </CardDescription>
        {total > 0 && (
          <CardAction>
            <Button variant="outline" size="sm" asChild>
              <Link href={`/licenses?expires=${WINDOW}`}>View all</Link>
            </Button>
          </CardAction>
        )}
      </CardHeader>
      <CardContent>
        {failed ? (
          <div className="flex items-center justify-between text-sm text-muted-foreground">
            Could not load expiring licenses.
            <Button variant="ghost" size="sm" onClick={() => { setLoading(true); load() }}>Retry</Button>
          </div>
        ) : loading ? (
          <div className="flex justify-center py-6"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
        ) : items.length > 0 ? (
          <ul className="divide-y">
            {items.slice(0, SHOWN).map(({ license, daysLeft }) => (
              <li key={license.id} className="flex items-center gap-4 py-2.5">
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium">
                    {license.attributes.name || <span className="italic text-muted-foreground">Unnamed</span>}
                  </div>
                  <div className="truncate text-xs text-muted-foreground">
                    {ownerOf(license) ?? <code>{license.attributes.key.slice(0, 13)}…</code>}
                    {String(license.attributes.status).toUpperCase() === 'SUSPENDED' ? ' · suspended' : ''}
                  </div>
                </div>
                <div className="text-right text-sm">
                  <div className={daysLeft <= 7 ? 'font-medium text-amber-600 dark:text-amber-400' : ''}>
                    {formatDaysLeft(daysLeft)}
                  </div>
                  <div className="text-xs text-muted-foreground">{formatDate(license.attributes.expiry)}</div>
                </div>
                <Button size="sm" variant="outline" disabled={renewing !== null} onClick={() => renew(license)}>
                  {renewing === license.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
                  Renew
                </Button>
              </li>
            ))}
          </ul>
        ) : null}
      </CardContent>
    </Card>
  )
}
