import { NextRequest, NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { SESSION_TTL_SECONDS } from '@/lib/api/client'

const COOKIE_NAME = 'keygen_session'
// The session token's Keygen id, kept so signing out can revoke the token.
const ID_COOKIE_NAME = 'keygen_session_id'
const COOKIE_OPTIONS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax' as const,
  path: '/',
  maxAge: SESSION_TTL_SECONDS, // the token itself expires then too
}

/** Keygen's URL for a token, with the account prefix in multiplayer mode. */
function tokenUrl(tokenId: string): string | null {
  const apiUrl = process.env.NEXT_PUBLIC_KEYGEN_API_URL
  if (!apiUrl) return null
  const singleplayer = process.env.NEXT_PUBLIC_KEYGEN_SINGLEPLAYER === 'true'
  const accountId = process.env.NEXT_PUBLIC_KEYGEN_ACCOUNT_ID
  if (!singleplayer && !accountId) return null
  const prefix = singleplayer ? '' : `/accounts/${encodeURIComponent(accountId!)}`
  return `${apiUrl}${prefix}/tokens/${encodeURIComponent(tokenId)}`
}

// GET — whether a token exists, and its Keygen id so Settings can tell this
// session from the others. Never the token itself.
export async function GET() {
  const cookieStore = await cookies()
  const token = cookieStore.get(COOKIE_NAME)?.value
  const tokenId = token ? cookieStore.get(ID_COOKIE_NAME)?.value ?? null : null
  return NextResponse.json({ hasToken: !!token, tokenId })
}

// POST — store a token in an httpOnly cookie
export async function POST(request: NextRequest) {
  try {
    const { token, tokenId } = await request.json()
    if (!token || typeof token !== 'string') {
      return NextResponse.json(
        { error: 'Token is required' },
        { status: 400 }
      )
    }

    const response = NextResponse.json({ success: true })
    response.cookies.set(COOKIE_NAME, token, COOKIE_OPTIONS)
    if (typeof tokenId === 'string' && tokenId) {
      response.cookies.set(ID_COOKIE_NAME, tokenId, COOKIE_OPTIONS)
    }
    return response
  } catch {
    return NextResponse.json(
      { error: 'Invalid request body' },
      { status: 400 }
    )
  }
}

// DELETE — sign out: revoke the session token at Keygen, then clear the
// cookies. Clearing the cookie alone left the token valid in Keygen, so a
// copy of it kept working after sign-out.
export async function DELETE() {
  const cookieStore = await cookies()
  const token = cookieStore.get(COOKIE_NAME)?.value
  const tokenId = cookieStore.get(ID_COOKIE_NAME)?.value
  const url = tokenId ? tokenUrl(tokenId) : null

  if (token && url) {
    // Best effort: an already expired or revoked token is fine, and
    // signing out must not fail because Keygen is unreachable.
    await fetch(url, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.api+json' },
      signal: AbortSignal.timeout(5000),
    }).catch(() => {})
  }

  const response = NextResponse.json({ success: true })
  response.cookies.set(COOKIE_NAME, '', { ...COOKIE_OPTIONS, maxAge: 0 })
  response.cookies.set(ID_COOKIE_NAME, '', { ...COOKIE_OPTIONS, maxAge: 0 })
  return response
}
