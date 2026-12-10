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

/**
 * How the amounts in a CSV were converted for display. Amounts the cart keeps in
 * won can be exported in dollars at a reference rate; a spreadsheet cannot tell
 * that by looking at the numbers, so the file itself has to say it.
 */
export interface CsvConversion {
  /** The currency the amounts are really stored in — the exact amounts (the cart uses KRW). */
  base: Currency
  /** Units of `base` per one unit of the display currency, e.g. won per US dollar. */
  rate: number
  /** true (the default) marks the values as approximate, not an actual charge. */
  approximate?: boolean
}

export interface CsvOptions {
  /** The UTF-8 BOM is on by default because Excel needs it for non-ASCII text. */
  bom?: boolean
  /**
   * Set when the amounts were converted for display. Adds a short notice under
   * the rows (base currency, display currency, reference rate, "approximate");
   * the data rows and their numeric cells are unchanged, so `SUM` still works.
   */
  conversion?: CsvConversion
}

/** The wording used in the CSV notice for reference-rate conversions. */
export const CSV_CONVERSION_NOTE =
  'Approximate values converted at reference rate; not the amount actually charged.'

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

/** `₩1,320` — grouped thousands, at most two decimals. */
function groupedNumber(value: number): string {
  const rounded = Math.round(value * 100) / 100
  const [whole, fraction] = String(rounded).split('.')
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  return fraction ? `${grouped}.${fraction}` : grouped
}

function currencySymbol(currency: Currency): string {
  return currency === 'KRW' ? '₩' : '$'
}

/**
 * The notice rows: label in column A, value in column B, so the money columns
 * (D, F, G, H) stay free of text and keep their sums.
 */
function conversionNotice(display: Currency, conversion: CsvConversion): string[] {
  const base = conversion.base
  // Nothing was converted, so there is nothing to warn about.
  if (base === display) return []
  const rate = safeRate(conversion.rate)
  const rows = [
    ['Amounts stored in', base],
    ['Amounts shown in', display],
    ['Reference rate', `${currencySymbol(display)}1 = ${currencySymbol(base)}${groupedNumber(rate)}`],
  ]
  if (conversion.approximate !== false) rows.push(['Note', CSV_CONVERSION_NOTE])
  return rows.map((row) => row.map(escapeCsvCell).join(','))
}

/**
 * The item table as CSV, one row per product plus a header row. Prices stay
 * numbers (no currency symbol) so a spreadsheet can sum them; the currency is
 * in the file name and in `itemsToJson`.
 *
 * With `options.conversion` the file also carries a blank row and a four-line
 * notice (stored currency, shown currency, reference rate, "approximate") after
 * the data, because Excel and Sheets show the converted numbers alone and give
 * no hint that they are a reference-rate estimate.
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
  if (options.conversion) {
    const notice = conversionNotice(currency, options.conversion)
    if (notice.length > 0) rows.push('', ...notice)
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

/**
 * `snapcarton-cart-20261208-1605.csv`, or `snapcarton-cart-USD-20261208-1605.csv`
 * when `currency` is given — local time, one file per minute. The currency is
 * optional so existing three-argument calls keep their exact file names.
 */
export function exportFileName(
  source: ExportSource,
  format: ExportFormat,
  now: Date = new Date(),
  currency?: Currency,
): string {
  const pad = (value: number) => String(value).padStart(2, '0')
  const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}`
  const tag = currency ? `-${currency}` : ''
  return `snapcarton-${source}${tag}-${stamp}.${format}`
}
