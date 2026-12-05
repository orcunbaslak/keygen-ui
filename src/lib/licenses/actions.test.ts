import { describe, expect, it } from 'vitest'
import type { License } from '@/lib/types/keygen'
import { licenseActions } from './actions'

const now = new Date('2026-12-05T12:00:00Z')
const day = 86_400_000
const license = (attributes: Partial<License['attributes']>) =>
  ({ id: 'l1', type: 'licenses', attributes: { status: 'ACTIVE', suspended: false, expiry: null, ...attributes } }) as unknown as License

describe('licenseActions', () => {
  it('an active license can be suspended, not reinstated', () => {
    expect(licenseActions(license({}), now)).toEqual({ suspend: true, reinstate: false, renew: false })
  })

  it('a suspended license can be reinstated, not suspended again', () => {
    expect(licenseActions(license({ status: 'SUSPENDED', suspended: true }), now)).toMatchObject({ suspend: false, reinstate: true })
  })

  // Each of these used to offer Reinstate, which Keygen refuses: "is not suspended".
  it.each(['EXPIRED', 'EXPIRING', 'INACTIVE', 'BANNED'] as const)('a %s license that is not suspended is never offered Reinstate', (status) => {
    const a = licenseActions(license({ status, expiry: new Date(now.getTime() + day).toISOString() }), now)
    expect(a.reinstate).toBe(false)
    expect(a.suspend).toBe(true)
  })

  it('expired and expiring licenses can be renewed', () => {
    expect(licenseActions(license({ status: 'EXPIRED', expiry: new Date(now.getTime() - day).toISOString() }), now).renew).toBe(true)
    expect(licenseActions(license({ status: 'EXPIRING', expiry: new Date(now.getTime() + day).toISOString() }), now).renew).toBe(true)
  })

  it('a suspended license whose expiry has passed can be reinstated and renewed', () => {
    const a = licenseActions(license({ status: 'SUSPENDED', suspended: true, expiry: new Date(now.getTime() - day).toISOString() }), now)
    expect(a).toEqual({ suspend: false, reinstate: true, renew: true })
  })

  it('a license with no expiry is never offered Renew', () => {
    expect(licenseActions(license({ status: 'EXPIRED' }), now).renew).toBe(false)
  })
})
