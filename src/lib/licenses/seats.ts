import type { License } from '@/lib/types/keygen'

export interface LicenseSeats {
  /** Machines activated on the license. */
  used: number
  /** The seat limit, or null when the license allows any number. */
  max: number | null
  /** used has reached max. */
  full: boolean
}

/**
 * Machines in use against the license's seat limit. Keygen reports the
 * machine count on the license's machines relationship (meta.count); the
 * license's own `uses` is a separate usage counter that activating a
 * machine does not touch.
 */
export function licenseSeats(license: License): LicenseSeats {
  const meta = (license.relationships?.machines as { meta?: { count?: number } } | undefined)?.meta
  const used = typeof meta?.count === 'number' ? meta.count : 0
  const limit = license.attributes.maxMachines
  const max = typeof limit === 'number' && limit > 0 ? limit : null
  return { used, max, full: max !== null && used >= max }
}

/** "1 / 2", or "3" with no limit. */
export function formatSeats({ used, max }: LicenseSeats): string {
  return max === null ? String(used) : `${used} / ${max}`
}
