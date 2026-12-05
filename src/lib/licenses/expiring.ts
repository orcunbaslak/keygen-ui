import type { License } from '@/lib/types/keygen'

const DAY_MS = 24 * 60 * 60 * 1000

/** Calendar days from `from` to `to` in the browser's time zone. */
function calendarDaysBetween(from: Date, to: Date): number {
  const start = new Date(from.getFullYear(), from.getMonth(), from.getDate())
  const end = new Date(to.getFullYear(), to.getMonth(), to.getDate())
  return Math.round((end.getTime() - start.getTime()) / DAY_MS) // round absorbs DST hours
}

export interface ExpiringLicense {
  license: License
  /** Calendar days until expiry: 0 is today, 1 is tomorrow. */
  daysLeft: number
}

/**
 * Licenses with an expiry still ahead of `now`, soonest first. Keygen can
 * only sort lists by creation date, so the dashboard sorts here.
 */
export function soonestExpiring(licenses: License[], now: Date = new Date()): ExpiringLicense[] {
  return licenses
    .flatMap((license) => {
      const expiry = license.attributes.expiry ? Date.parse(license.attributes.expiry) : NaN
      if (Number.isNaN(expiry) || expiry <= now.getTime()) return []
      return [{ license, expiry, daysLeft: calendarDaysBetween(now, new Date(expiry)) }]
    })
    .sort((a, b) => a.expiry - b.expiry)
    .map(({ license, daysLeft }) => ({ license, daysLeft }))
}

/** "today", "tomorrow", "in 5 days". */
export function formatDaysLeft(daysLeft: number): string {
  if (daysLeft <= 0) return 'today'
  if (daysLeft === 1) return 'tomorrow'
  return `in ${daysLeft} days`
}
