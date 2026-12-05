import type { License } from '@/lib/types/keygen'

export interface LicenseActions {
  suspend: boolean
  reinstate: boolean
  renew: boolean
}

/**
 * Which lifecycle actions Keygen will accept for a license.
 *
 * Driven by the `suspended` flag, not `status`: status is a single summary
 * where BANNED > SUSPENDED > EXPIRED > EXPIRING > INACTIVE > ACTIVE, so a
 * license that is suspended *and* expired reads EXPIRED once reinstated, and
 * an expired, inactive or banned license is not suspended at all. Keygen
 * answers reinstate on any of those with 422 "is not suspended" (verified on
 * v1.7.5), which is what offering Reinstate for every non-ACTIVE license did.
 *
 * Renew needs the policy to have a duration, which the license does not
 * carry, so it is offered once the license is expiring or past its expiry;
 * Keygen's own message explains the rare policy that cannot renew.
 */
export function licenseActions(license: License, now: Date = new Date()): LicenseActions {
  const { suspended, status, expiry } = license.attributes
  const expired = !!expiry && new Date(expiry).getTime() <= now.getTime()
  return {
    suspend: !suspended,
    reinstate: !!suspended,
    renew: !!expiry && (status === 'EXPIRED' || status === 'EXPIRING' || expired),
  }
}
