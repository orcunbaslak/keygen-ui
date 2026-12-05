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
 * Renew is offered on any license with an expiry, not only an expiring one:
 * Keygen extends the expiry by the policy's duration whenever asked, so a
 * customer can pay ahead. A license without an expiry has nothing to extend.
 * Renew also needs the policy to have a duration, which the license does
 * not carry; Keygen's own message explains the rare policy that cannot.
 */
export function licenseActions(license: License): LicenseActions {
  const { suspended, expiry } = license.attributes
  return {
    suspend: !suspended,
    reinstate: !!suspended,
    renew: !!expiry,
  }
}
