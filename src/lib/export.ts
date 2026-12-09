/**
 * CSV and JSON export for a scan result or the cart.
 *
 * Everything here is pure and unit-tested: the React layer only decides *which*
 * list to export and hands the text to `downloadTextFile`. The CSV follows
 * RFC 4180 (CRLF rows, quotes doubled, commas/newlines quoted) and starts with a
 * UTF-8 BOM so Excel opens Korean product names without mojibake.
 */

import { cartTotals } from './cart'
import { BASE_CURRENCY, DEFAULT_KRW_PER_USD, safeRate } from './currency'
import type { Currency, ScanItem } from './parse'

export type ExportSource = 'scan' | 'cart'
export type ExportFormat = 'csv' | 'json'

/** Bumped if the JSON shape changes; consumers can branch on it. (2: adds `conversion`.) */
export const EXPORT_SCHEMA_VERSION = 2

const BOM = '\uFEFF'
const CRLF = '\r\n'

const CSV_HEADER = [
  'Name',
  'Quantity',
  'Unit',
  'List price',
  'Discount %',
  'Unit price',
  'Line total',
  'Line list total',
] as const

export interface CsvOptions {
  /** The UTF-8 BOM is on by default because Excel needs it for non-ASCII text. */
  bom?: boolean
}

export interface ExportMeta {
  source: ExportSource
  currency: Currency
  store?: string | null
  date?: string | null
  /** Cart target (coupon minimum / free-shipping threshold), when exporting a cart. */
  target?: number | null
  /** Won per US dollar, when the exported amounts were converted for display. */
  rate?: number
  /** true when any exported amount came from a reference-rate conversion. */
  converted?: boolean
  /** Injected by tests so `exportedAt` is deterministic. */
  now?: Date
}

/**
 * How the exported amounts relate to the won amounts the cart actually stores.
 * `null` means the numbers in the file are the exact amounts that were entered.
 */
export interface ExportConversion {
  base: Currency
  display: Currency
  rate: number
  approximate: boolean
}

export interface ExportItem {
  name: string
  qty: number
  unit: string | null
  listPrice: number
  unitPrice: number
  discountPercent: number
  lineTotal: number
  lineListTotal: number
}

export interface ExportDocument {
  app: 'SnapCartOn'
  schemaVersion: number
  exportedAt: string
  source: ExportSource
  currency: Currency
  store: string | null
  date: string | null
  target: number | null
  conversion: ExportConversion | null
  items: ExportItem[]
  totals: {
    rows: number
    units: number
    list: number
    paid: number
    savings: number
    savingsPercent: number
  }
}

/**
 * One RFC 4180 cell. Text that a spreadsheet would treat as a formula (`=`,
 * `+`, `@`) gets a leading apostrophe, which Excel and Sheets read as "plain
 * text" — product names come from a vision model, so they are not trusted.
 */
export function escapeCsvCell(text: string): string {
  const guarded = /^[=+@\t\r]/.test(text) ? `'${text}` : text
  return /[",\r\n]/.test(guarded) ? `"${guarded.replace(/"/g, '""')}"` : guarded
}

function qtyOf(item: ScanItem): number {
  const qty = Number.isFinite(item.qty) && item.qty > 0 ? item.qty : 1
  return Math.min(999, Math.max(1, Math.round(qty)))
}

/** Money as a bare number: ₩1,788 → 1788, $4.8 → 4.80. */
function moneyCell(value: number, currency: Currency): string {
  const safe = Number.isFinite(value) ? value : 0
  if (currency === 'KRW') return String(Math.round(safe))
  return (Math.round(safe * 100) / 100).toFixed(2)
}

function moneyValue(value: number, currency: Currency): number {
  const safe = Number.isFinite(value) ? value : 0
  return currency === 'KRW' ? Math.round(safe) : Math.round(safe * 100) / 100
}

/** Discount rate as typed, without a % sign: 20 → "20", 12.5 → "12.5". */
function percentCell(value: number): string {
  const safe = Number.isFinite(value) ? Math.min(100, Math.max(0, value)) : 0
  return String(Math.round(safe * 10) / 10)
}

/**
 * The item table as CSV, one row per product plus a header row. Prices stay
 * numbers (no currency symbol) so a spreadsheet can sum them; the currency is
 * in the file name and in `itemsToJson`.
 */
export function itemsToCsv(
  items: readonly ScanItem[],
  currency: Currency,
  options: CsvOptions = {},
): string {
  const rows: string[] = [CSV_HEADER.join(',')]
  for (const item of items) {
    const qty = qtyOf(item)
    rows.push(
      [
        escapeCsvCell(item.name ?? ''),
        String(qty),
        escapeCsvCell(item.unit ?? ''),
        moneyCell(item.listPrice, currency),
        percentCell(item.discountPercent),
        moneyCell(item.price, currency),
        moneyCell(item.price * qty, currency),
        moneyCell(item.listPrice * qty, currency),
      ].join(','),
    )
  }
  const body = `${rows.join(CRLF)}${CRLF}`
  return options.bom === false ? body : `${BOM}${body}`
}

/**
 * The same data as a JSON document with metadata (app, schema version, export
 * time, source, currency, store, date, cart target), one object per item and
 * the reconciled totals.
 */
export function itemsToJson(items: readonly ScanItem[], meta: ExportMeta): string {
  const { currency } = meta
  const totals = cartTotals(items, currency)
  const doc: ExportDocument = {
    app: 'SnapCartOn',
    schemaVersion: EXPORT_SCHEMA_VERSION,
    exportedAt: (meta.now ?? new Date()).toISOString(),
    source: meta.source,
    currency,
    store: meta.store ?? null,
    date: meta.date ?? null,
    target: meta.target ?? null,
    conversion: meta.converted
      ? {
          base: BASE_CURRENCY,
          display: currency,
          rate: safeRate(meta.rate ?? DEFAULT_KRW_PER_USD),
          approximate: true,
        }
      : null,
    items: items.map((item) => {
      const qty = qtyOf(item)
      return {
        name: item.name,
        qty,
        unit: item.unit ?? null,
        listPrice: moneyValue(item.listPrice, currency),
        unitPrice: moneyValue(item.price, currency),
        discountPercent: Math.round(Math.min(100, Math.max(0, item.discountPercent)) * 10) / 10,
        lineTotal: moneyValue(item.price * qty, currency),
        lineListTotal: moneyValue(item.listPrice * qty, currency),
      }
    }),
    totals,
  }
  return `${JSON.stringify(doc, null, 2)}\n`
}

/** `snapcarton-cart-20261208-1605.csv` — local time, one file per minute. */
export function exportFileName(
  source: ExportSource,
  format: ExportFormat,
  now: Date = new Date(),
): string {
  const pad = (value: number) => String(value).padStart(2, '0')
  const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}`
  return `snapcarton-${source}-${stamp}.${format}`
}
