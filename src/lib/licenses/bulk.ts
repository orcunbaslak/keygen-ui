import type { License } from '@/lib/types/keygen'

export type BulkAction = 'suspend' | 'reinstate' | 'renew'

/** Keygen sends a `suspended` flag; fall back to the status. */
export const isSuspended = (license: License) =>
  (license.attributes as { suspended?: boolean }).suspended ?? String(license.attributes.status).toUpperCase() === 'SUSPENDED'

/** Whether Keygen accepts the action on this license. Renew needs an expiry to extend. */
export function canApply(license: License, action: BulkAction): boolean {
  switch (action) {
    case 'suspend': return !isSuspended(license)
    case 'reinstate': return isSuspended(license)
    case 'renew': return !!license.attributes.expiry
  }
}

/** The selected licenses an action can apply to. */
export function bulkTargets(licenses: License[], action: BulkAction): License[] {
  return licenses.filter((l) => canApply(l, action))
}

export interface BulkResult<T> {
  succeeded: T[]
  failed: { item: T; error: unknown }[]
}

/**
 * Runs `fn` over every item, a few at a time so Keygen's rate limit isn't
 * hit, and collects failures instead of stopping at the first one.
 */
export async function runBulk<T>(items: T[], fn: (item: T) => Promise<unknown>, concurrency = 4): Promise<BulkResult<T>> {
  const result: BulkResult<T> = { succeeded: [], failed: [] }
  let next = 0
  const worker = async () => {
    while (next < items.length) {
      const item = items[next++]
      try {
        await fn(item)
        result.succeeded.push(item)
      } catch (error) {
        result.failed.push({ item, error })
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, worker))
  return result
}
