import type { License } from '@/lib/types/keygen'
import { isSuspended } from './bulk'

/** Quotes a CSV field when it holds a comma, quote or line break. */
export function csvField(value: unknown): string {
  const s = value === null || value === undefined ? '' : String(value)
  // A leading = + - @ makes spreadsheets run the cell as a formula.
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
}

const relationship = (license: License, name: string) =>
  license.relationships?.[name] as { data?: { id?: string } | null; meta?: { count?: number } } | undefined

export interface CsvLookups {
  /** user id -> email */
  owners?: Record<string, string>
  /** policy id -> name */
  policies?: Record<string, string>
}

/** One row per license, with a header, CRLF line endings (what Excel expects). */
export function licensesToCsv(licenses: License[], lookups: CsvLookups = {}): string {
  const header = ['Name', 'Key', 'Status', 'Suspended', 'Owner', 'Policy', 'Machines', 'Max machines', 'Expiry', 'Created', 'ID']
  const rows = licenses.map((l) => {
    const owner = relationship(l, 'owner')?.data?.id
    const policy = relationship(l, 'policy')?.data?.id
    const maxMachines = (l.attributes as { maxMachines?: number | null }).maxMachines
    return [
      l.attributes.name,
      l.attributes.key,
      String(l.attributes.status).toUpperCase(),
      isSuspended(l) ? 'yes' : 'no',
      owner ? lookups.owners?.[owner] ?? owner : '',
      policy ? lookups.policies?.[policy] ?? policy : '',
      relationship(l, 'machines')?.meta?.count ?? 0, // Keygen's machine count
      maxMachines ?? '',
      l.attributes.expiry ?? '',
      l.attributes.created,
      l.id,
    ]
  })
  return [header, ...rows].map((r) => r.map(csvField).join(',')).join('\r\n') + '\r\n'
}
