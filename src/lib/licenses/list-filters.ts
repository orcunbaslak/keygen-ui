import type { LicenseFilters } from '@/lib/types/keygen'

export type ExpiryFilter = 'any' | '7d' | '30d' | '90d' | 'expired'
export type SortOrder = 'newest' | 'oldest'

/** The license list's dropdowns, besides status. */
export interface LicenseListFilters {
  product: string // 'all' or a product id
  owner: string // 'all' or a user id
  expiry: ExpiryFilter
  sort: SortOrder
}

export const DEFAULT_LIST_FILTERS: LicenseListFilters = {
  product: 'all',
  owner: 'all',
  expiry: 'any',
  sort: 'newest',
}

export const EXPIRY_OPTIONS: { value: ExpiryFilter; label: string }[] = [
  { value: 'any', label: 'Any expiry' },
  { value: '7d', label: 'Expires within 7 days' },
  { value: '30d', label: 'Expires within 30 days' },
  { value: '90d', label: 'Expires within 90 days' },
  { value: 'expired', label: 'Already expired' },
]

/** The dropdowns as Keygen list filters. */
export function toLicenseFilters(state: LicenseListFilters): LicenseFilters {
  const filters: LicenseFilters = {}
  if (state.product !== 'all') filters.product = state.product
  if (state.owner !== 'all') filters.owner = state.owner
  if (state.expiry === 'expired') filters.expired = true
  else if (state.expiry !== 'any') filters.expiresWithin = state.expiry
  // Keygen sorts by creation date only, newest first unless told otherwise.
  if (state.sort === 'oldest') filters.order = 'asc'
  return filters
}

/** How many of these filters differ from the defaults (sort is not a filter). */
export function activeFilterCount(state: LicenseListFilters): number {
  return (['product', 'owner', 'expiry'] as const).filter((k) => state[k] !== DEFAULT_LIST_FILTERS[k]).length
}
