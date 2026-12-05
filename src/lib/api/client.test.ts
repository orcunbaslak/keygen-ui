import { afterEach, describe, expect, it, vi } from 'vitest'
import { KeygenClient } from './client'
import { isAuthError, isKeygenApiError, isNetworkError } from '@/lib/utils/error-guards'

function respond(status: number, body: unknown) {
  return vi.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
    headers: new Headers(),
  })
}

const client = (singleplayer: boolean) =>
  new KeygenClient({ apiUrl: 'https://kg.test/v1', accountId: 'acc-1', singleplayer, token: 'tok' })

afterEach(() => vi.unstubAllGlobals())

describe('KeygenClient URLs (server side, no proxy)', () => {
  it('singleplayer leaves out the account segment', async () => {
    const f = respond(200, { data: [] })
    vi.stubGlobal('fetch', f)
    await client(true).request('licenses', { params: { page: { size: 10, number: 2 } } })
    expect(f.mock.calls[0][0]).toBe('https://kg.test/v1/licenses?page%5Bsize%5D=10&page%5Bnumber%5D=2')
  })

  it('multiplayer scopes the request to the account', async () => {
    const f = respond(200, { data: [] })
    vi.stubGlobal('fetch', f)
    await client(false).request('licenses/abc/actions/reinstate', { method: 'POST' })
    expect(f.mock.calls[0][0]).toBe('https://kg.test/v1/accounts/acc-1/licenses/abc/actions/reinstate')
    expect(f.mock.calls[0][1]).toMatchObject({ method: 'POST', headers: { Authorization: 'Bearer tok' } })
  })
})

describe('KeygenClient errors', () => {
  it("carries Keygen's own detail and code", async () => {
    vi.stubGlobal('fetch', respond(422, { errors: [{ title: 'Unprocessable resource', detail: 'is not suspended', code: 'LICENSE_NOT_SUSPENDED' }] }))
    const err = await client(true).request('licenses/x/actions/reinstate', { method: 'POST' }).catch((e) => e)
    expect(isKeygenApiError(err)).toBe(true)
    expect(err).toMatchObject({ status: 422, message: 'is not suspended' })
  })

  it('401 and 403 are auth errors', async () => {
    vi.stubGlobal('fetch', respond(403, { errors: [{ detail: 'forbidden' }] }))
    expect(isAuthError(await client(true).request('me').catch((e) => e))).toBe(true)
  })

  it('a failed connection is a network error', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('fetch failed')))
    expect(isNetworkError(await client(true).request('me').catch((e) => e))).toBe(true)
  })
})

describe('KeygenClient list counts', () => {
  it("a limit is sent as the first page, so Keygen includes the list's count", async () => {
    const c = client(true)
    expect(c.buildPaginationParams({ limit: 1 })).toEqual({ page: { size: 1, number: 1 } })
    expect(c.buildPaginationParams({ limit: 5, page: { size: 25, number: 2 } })).toEqual({ page: { size: 25, number: 2 } })
  })

  it('surfaces links.meta.count as meta.count', async () => {
    vi.stubGlobal('fetch', respond(200, { data: [{ id: 'a' }], links: { meta: { pages: 32, count: 32 } } }))
    const res = await client(true).request('licenses', { params: { page: { size: 1, number: 1 } } })
    expect(res.meta).toEqual({ pages: 32, count: 32 })
  })

  it('keeps a meta Keygen did send', async () => {
    vi.stubGlobal('fetch', respond(200, { data: [], meta: { count: 3 }, links: { meta: { count: 9 } } }))
    expect((await client(true).request('licenses')).meta).toEqual({ count: 3 })
  })
})
