/**
 * The license lifecycle against a real Keygen server: what the dashboard
 * offers (licenseActions) must be exactly what Keygen accepts. Skipped unless
 * KEYGEN_TEST_URL is set - see tests/live/README.md. Creates its own product,
 * policies and licenses and deletes the product (and so all of them) after.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import nodeFetch from 'node-fetch'
import { KeygenClient } from '@/lib/api/client'
import { licenseActions } from '@/lib/licenses/actions'
import type { License } from '@/lib/types/keygen'

const url = process.env.KEYGEN_TEST_URL
const host = process.env.KEYGEN_TEST_HOST
const email = process.env.KEYGEN_TEST_EMAIL
const password = process.env.KEYGEN_TEST_PASSWORD

// Node's built-in fetch replaces a Host header, which a Keygen reached by IP
// or service name needs (Rails host authorization); node-fetch keeps it.
const upstream = (input: string, init: { headers?: Record<string, string> } & Record<string, unknown> = {}) =>
  nodeFetch(input, {
    ...init,
    headers: { ...init.headers, ...(host ? { Host: host, 'X-Forwarded-Proto': 'https' } : {}) },
  } as Parameters<typeof nodeFetch>[1])

const DAY = 86_400

describe.skipIf(!url)('license lifecycle against a live Keygen', () => {
  let kg: KeygenClient
  let productId: string
  const policy: Record<'timed' | 'perpetual', string> = { timed: '', perpetual: '' }

  const post = <T>(path: string, body?: unknown) => kg.request<T>(path, { method: 'POST', body })
  const license = async (policyId: string, attributes: Record<string, unknown> = {}) =>
    (await post<License>('licenses', { data: { type: 'licenses', attributes, relationships: { policy: { data: { type: 'policies', id: policyId } } } } })).data!
  const reload = async (id: string) => (await kg.request<License>(`licenses/${id}`)).data!
  // Keygen's answer to an action: 'ok', or its error detail.
  const attempt = async (id: string, action: 'suspend' | 'reinstate' | 'renew') => {
    try {
      await post(`licenses/${id}/actions/${action}`)
      return 'ok'
    } catch (e) {
      return (e as Error).message
    }
  }
  // Every action is offered exactly when Keygen accepts it.
  const offeredMatchesKeygen = async (id: string) => {
    for (const action of ['suspend', 'reinstate', 'renew'] as const) {
      const before = await reload(id)
      const offered = licenseActions(before)[action]
      const accepted = (await attempt(id, action)) === 'ok'
      const seen = { status: before.attributes.status, action, offered, accepted }
      expect(seen).toMatchObject({ accepted: offered })
      if (accepted && action === 'suspend') await attempt(id, 'reinstate')
      if (accepted && action === 'reinstate') await attempt(id, 'suspend')
    }
  }

  beforeAll(async () => {
    vi.stubGlobal('fetch', upstream)
    const res = await upstream(`${url}/tokens`, {
      method: 'POST',
      headers: { Accept: 'application/vnd.api+json', Authorization: `Basic ${Buffer.from(`${email}:${password}`).toString('base64')}` },
    })
    const token = ((await res.json()) as { data: { attributes: { token: string } } }).data.attributes.token
    kg = new KeygenClient({ apiUrl: url!, accountId: process.env.KEYGEN_TEST_ACCOUNT_ID ?? '', singleplayer: !process.env.KEYGEN_TEST_ACCOUNT_ID, token })

    productId = (await post<{ id: string }>('products', { data: { type: 'products', attributes: { name: `live-test ${Date.now()}` } } })).data!.id
    const mkPolicy = async (attributes: Record<string, unknown>) =>
      (await post<{ id: string }>('policies', { data: { type: 'policies', attributes: { name: 'live-test', ...attributes }, relationships: { product: { data: { type: 'products', id: productId } } } } })).data!.id
    policy.timed = await mkPolicy({ duration: 30 * DAY })
    policy.perpetual = await mkPolicy({})
  })

  afterAll(async () => {
    if (productId) await kg.request(`products/${productId}`, { method: 'DELETE' }).catch(() => {})
    vi.unstubAllGlobals()
  })

  it('reinstates a suspended license, and only a suspended one', async () => {
    const l = await license(policy.timed)
    expect(await attempt(l.id, 'reinstate')).toBe('is not suspended')
    expect(await attempt(l.id, 'suspend')).toBe('ok')
    expect((await reload(l.id)).attributes).toMatchObject({ status: 'SUSPENDED', suspended: true })
    expect(await attempt(l.id, 'reinstate')).toBe('ok')
    expect((await reload(l.id)).attributes).toMatchObject({ status: 'ACTIVE', suspended: false })
  })

  it('a suspended license past its expiry reads SUSPENDED, then EXPIRED once reinstated', async () => {
    const l = await license(policy.timed, { expiry: new Date(Date.now() - DAY * 1000).toISOString() })
    await attempt(l.id, 'suspend')
    expect((await reload(l.id)).attributes.status).toBe('SUSPENDED')
    expect(await attempt(l.id, 'reinstate')).toBe('ok')
    const after = await reload(l.id)
    expect(after.attributes.status).toBe('EXPIRED')
    // The old menu judged by status and would offer Reinstate here again.
    expect(licenseActions(after).reinstate).toBe(false)
  })

  it.each([
    ['active', 'timed', {}, false],
    ['expiring', 'timed', { expiry: new Date(Date.now() + 2 * DAY * 1000).toISOString() }, false],
    ['expired', 'timed', { expiry: new Date(Date.now() - DAY * 1000).toISOString() }, false],
    ['suspended', 'timed', {}, true],
    ['perpetual (no expiry)', 'perpetual', {}, false],
  ] as const)('on a license that is %s, the menu offers exactly what Keygen accepts', async (_name, kind, attributes, suspend) => {
    const l = await license(policy[kind], attributes)
    if (suspend) await attempt(l.id, 'suspend')
    await offeredMatchesKeygen(l.id)
  })

  it('on a banned license (its owner is banned), the menu offers exactly what Keygen accepts', async () => {
    const user = (await post<{ id: string }>('users', { data: { type: 'users', attributes: { email: `live-test-${Date.now()}@example.com` } } })).data!
    try {
      const l = (await post<License>('licenses', { data: { type: 'licenses', relationships: {
        policy: { data: { type: 'policies', id: policy.timed } },
        owner: { data: { type: 'users', id: user.id } },
      } } })).data!
      await post(`users/${user.id}/actions/ban`)
      expect((await reload(l.id)).attributes.status).toBe('BANNED')
      await offeredMatchesKeygen(l.id)
    } finally {
      await kg.request(`users/${user.id}`, { method: 'DELETE' }).catch(() => {})
    }
  })

  it("Keygen's reason for refusing to renew a perpetual license reaches the caller", async () => {
    const l = await license(policy.perpetual, { expiry: new Date(Date.now() - DAY * 1000).toISOString() })
    expect(await attempt(l.id, 'renew')).toBe('cannot be renewed because the policy does not have a duration')
  })
})
