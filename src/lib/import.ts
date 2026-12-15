/**
 * Restoring a cart from a JSON file.
 *
 * SnapCartOn writes three kinds of JSON that can hold a cart:
 *  - an export document (`app: 'SnapCartOn'`, `schemaVersion`) from the CSV/JSON
 *    buttons — its amounts are in the document's `currency`;
 *  - a cart backup (`kind: 'cart-storage-backup'`) from the repair banner — each
 *    entry keeps the exact localStorage text it came from, so a damaged cart
 *    that was copied aside can be read back;
 *  - a stored cart (`version: 1 | 2`) — what `snapcarton.cart.v2` holds, v2 in
 *    won and a pre-v2 copy in whatever currency was selected at the time.
 * A bare list of items is accepted too; its amounts are read as won, because won
 * is the app's canonical store and reading them as dollars would multiply every
 * price by the reference rate.
 *
 * Everything below the file read is pure and unit-tested. Validation is
 * deliberately strict about shapes and forgiving about numbers: a line that
 * cannot become a sane cart line is skipped and counted, never turned into a
 * NaN or a negative price, and a file whose version this build does not know is
 * refused with a clear message instead of being half-understood.
 */

import { DEFAULT_TARGET, type CartItem, type CartState } from './cart'
import { BASE_CURRENCY, DEFAULT_KRW_PER_USD, convertItem, convertMoney, safeRate } from './currency'
import { EXPORT_SCHEMA_VERSION } from './export'
import { detectCurrency, normalizeItem, toNumber, type Currency, type ScanItem } from './parse'
import { CART_STORAGE_KEY, LEGACY_CART_STORAGE_KEY } from './storage'

/** The stored-cart schema this build writes (see `storage.ts`). */
const STORED_SCHEMA_VERSION = 2

/** Same ceiling as a stored cart: a restore must not build a cart the app cannot save. */
export const MAX_IMPORT_ITEMS = 200

const MAX_TEXT = 120

export type CartImportErrorCode =
  /** The file has no text at all. */
  | 'empty'
  /** The text is not JSON. */
  | 'bad_json'
  /** JSON, but nothing in it looks like a SnapCartOn cart. */
  | 'not_a_cart'
  /** A cart, but not one readable line came out of it. */
  | 'no_items'
  /** Written by a newer SnapCartOn whose shape this build does not know. */
  | 'newer_version'
  /** A backup whose entries hold no cart that can be read back. */
  | 'backup_unreadable'

export class CartImportError extends Error {
  readonly code: CartImportErrorCode

  constructor(code: CartImportErrorCode, message?: string) {
    super(message ?? code)
    this.name = 'CartImportError'
    this.code = code
  }
}

/** Where the cart in the file came from, so the UI can say what it restored. */
export type ImportedFrom = 'export' | 'backup' | 'stored' | 'items'

export interface ImportedCart {
  /** A cart in the app's stored shape: won amounts, display currency and rate. */
  cart: CartState
  from: ImportedFrom
  /** Lines that were restored. */
  itemCount: number
  /** Lines the file held that could not be read (or were past the ceiling). */
  droppedItems: number
  /** The currency the file's amounts were in. */
  currency: Currency
  store: string | null
  date: string | null
  exportedAt: string | null
  /** For a backup file: the localStorage key whose copy was restored. */
  backupKey: string | null
}

export interface ImportOptions {
  /**
   * Currency for a file that names none. The UI passes the cart's current
   * display currency; a bare item list still counts as won (see above).
   */
  fallbackCurrency?: Currency
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function textField(value: unknown): string | null {
  if (typeof value !== 'string' && typeof value !== 'number') return null
  const text = String(value).replace(/\s+/g, ' ').trim()
  return text ? text.slice(0, MAX_TEXT) : null
}

interface LinesRead {
  items: CartItem[]
  /** Lines the file's list claimed to hold. */
  total: number
  dropped: number
}

/**
 * Normalizes one list of lines and converts them to won. A line that cannot be
 * normalized is skipped and counted; lines past the ceiling count as skipped
 * too, because the next save would drop them anyway.
 */
function readLines(raw: unknown, currency: Currency, rate: number): LinesRead {
  if (!Array.isArray(raw)) return { items: [], total: 0, dropped: 0 }
  const approx = currency !== BASE_CURRENCY
  const items: CartItem[] = []
  let dropped = Math.max(0, raw.length - MAX_IMPORT_ITEMS)
  for (const entry of raw.slice(0, MAX_IMPORT_ITEMS)) {
    const normalized = normalizeItem(entry, currency)
    if (!normalized) {
      dropped += 1
      continue
    }
    const won: ScanItem =
      currency === BASE_CURRENCY ? normalized : convertItem(normalized, currency, BASE_CURRENCY, rate)
    const item: CartItem = { ...won, id: `import_${items.length}` }
    // A won amount derived from a dollar figure stays marked "≈" on screen.
    if (approx) item.approx = true
    items.push(item)
  }
  return { items, total: raw.length, dropped }
}

/** A target in won: the file's value converted, or the usual amount for that currency. */
function readTargetWon(raw: unknown, currency: Currency, rate: number): number {
  const value = toNumber(raw)
  if (value !== null && Number.isFinite(value) && value >= 0) {
    return convertMoney(value, currency, BASE_CURRENCY, rate)
  }
  return convertMoney(DEFAULT_TARGET[currency], currency, BASE_CURRENCY, rate)
}

interface ImportMeta {
  from: ImportedFrom
  currency: Currency
  store: string | null
  date: string | null
  exportedAt: string | null
  backupKey: string | null
}

/** Puts the read lines into a cart shell and pairs them with what the file said. */
function result(shell: CartState, read: LinesRead, meta: ImportMeta): ImportedCart {
  return {
    ...meta,
    cart: { ...shell, items: read.items },
    itemCount: read.items.length,
    droppedItems: read.dropped,
  }
}

function isNewerVersion(value: unknown, known: number): boolean {
  return typeof value === 'number' && Number.isFinite(value) && value > known
}

/* ---------- Export documents ---------- */

function isExportDocument(doc: Record<string, unknown>): boolean {
  return doc.app === 'SnapCartOn' || typeof doc.schemaVersion === 'number'
}

/** An export document: amounts are in `currency`, converted for display at `conversion.rate`. */
function fromExport(doc: Record<string, unknown>, fallback: Currency): ImportedCart {
  if (isNewerVersion(doc.schemaVersion, EXPORT_SCHEMA_VERSION)) {
    throw new CartImportError('newer_version')
  }
  if (!Array.isArray(doc.items)) throw new CartImportError('not_a_cart')

  const currency = detectCurrency(doc.currency, fallback)
  const conversion = isPlainObject(doc.conversion) ? doc.conversion : null
  // A cart exported while shown in dollars records the rate it was converted at;
  // using it again turns the displayed figures back into the won they came from.
  const rate = safeRate(conversion ? conversion.rate : DEFAULT_KRW_PER_USD)
  const read = readLines(doc.items, currency, rate)

  return result(
    { currency, rate, target: readTargetWon(doc.target, currency, rate), items: [] },
    read,
    {
      from: 'export',
      currency,
      store: textField(doc.store),
      date: textField(doc.date),
      exportedAt: textField(doc.exportedAt),
      backupKey: null,
    },
  )
}

/* ---------- Stored carts ---------- */

function isStoredCart(doc: Record<string, unknown>): boolean {
  return typeof doc.version === 'number' || typeof doc.currency === 'string' || typeof doc.rate === 'number'
}

/**
 * A stored cart. v2 keeps won amounts (`version: 2`, or a `rate` next to no
 * version); a v1 copy keeps amounts in the currency that was selected then, so
 * they are converted here and marked approximate when that currency is dollars.
 */
function fromStored(doc: Record<string, unknown>, fallback: Currency): ImportedCart {
  if (isNewerVersion(doc.version, STORED_SCHEMA_VERSION)) throw new CartImportError('newer_version')
  if (!Array.isArray(doc.items)) throw new CartImportError('not_a_cart')

  const hasVersion = typeof doc.version === 'number' && Number.isFinite(doc.version)
  const inWon = hasVersion ? (doc.version as number) >= 2 : typeof doc.rate === 'number'
  const currency = detectCurrency(doc.currency, fallback)

  const meta: ImportMeta = {
    from: 'stored',
    currency,
    store: null,
    date: null,
    exportedAt: null,
    backupKey: null,
  }

  if (inWon) {
    const rate = safeRate(doc.rate)
    const read = readLines(doc.items, BASE_CURRENCY, rate)
    return result(
      { currency, rate, target: readTargetWon(doc.target, BASE_CURRENCY, rate), items: [] },
      read,
      meta,
    )
  }

  // v1: no reference rate was stored, so the default one is the reference.
  const rate = DEFAULT_KRW_PER_USD
  const read = readLines(doc.items, currency, rate)
  return result(
    { currency, rate, target: readTargetWon(doc.target, currency, rate), items: [] },
    read,
    meta,
  )
}

/* ---------- Backup files ---------- */

function isBackupDocument(doc: Record<string, unknown>): boolean {
  if (doc.kind === 'cart-storage-backup' && Array.isArray(doc.entries)) return true
  if (!Array.isArray(doc.entries)) return false
  return doc.entries.some(
    (entry) =>
      isPlainObject(entry) && (typeof entry.raw === 'string' || isPlainObject(entry.data)),
  )
}

function parsedOrNull(raw: unknown): unknown {
  if (typeof raw !== 'string') return null
  try {
    return JSON.parse(raw) as unknown
  } catch {
    return null
  }
}

/** v2 first, then the pre-v2 copy, then anything else the file kept. */
function backupRank(key: string): number {
  if (key === CART_STORAGE_KEY) return 0
  if (key === LEGACY_CART_STORAGE_KEY) return 1
  return 2
}
/**
 * A backup from the repair banner. Each entry holds the original text, so this
 * picks the best entry that still parses as a cart: a readable v2 copy wins over
 * the older one, and within one key the newest entry wins, because the list is
 * appended to and its last record is the most recent cart. A newer-version entry
 * is only reported when nothing else could be restored.
 */
function fromBackup(doc: Record<string, unknown>, fallback: Currency): ImportedCart {
  const entries = (Array.isArray(doc.entries) ? doc.entries : [])
    .filter((entry): entry is Record<string, unknown> => isPlainObject(entry))
    .map((entry, index) => ({
      entry,
      index,
      key: typeof entry.key === 'string' ? entry.key : '',
    }))
    .sort((a, b) => backupRank(a.key) - backupRank(b.key) || b.index - a.index)

  let sawCart = false
  let newer = false
  for (const { entry, key } of entries) {
    const data = isPlainObject(entry.data) ? entry.data : parsedOrNull(entry.raw)
    if (!isPlainObject(data) || !Array.isArray(data.items)) continue
    sawCart = true
    try {
      const imported = fromStored(data, fallback)
      if (imported.itemCount > 0) {
        return { ...imported, from: 'backup', backupKey: key || null }
      }
    } catch (error) {
      if (error instanceof CartImportError && error.code === 'newer_version') newer = true
    }
  }

  if (newer) throw new CartImportError('newer_version')
  if (sawCart) throw new CartImportError('no_items')
  throw new CartImportError('backup_unreadable')
}

/* ---------- Item lists ---------- */

/** Items with no cart object around them; read as won (see the file comment). */
function fromItems(raw: unknown[], fallback: Currency): ImportedCart {
  const currency = BASE_CURRENCY
  const rate = DEFAULT_KRW_PER_USD
  const read = readLines(raw, currency, rate)
  return result(
    {
      // The file says nothing about display, so the cart keeps the one on screen.
      currency: fallback,
      rate,
      target: convertMoney(DEFAULT_TARGET[fallback], fallback, BASE_CURRENCY, rate),
      items: [],
    },
    read,
    { from: 'items', currency, store: null, date: null, exportedAt: null, backupKey: null },
  )
}

/* ---------- Entry point ---------- */

/**
 * Reads a downloaded JSON file back into a cart. Throws `CartImportError` with a
 * code the UI turns into a sentence; an empty cart object or an unreadable list
 * is an error, not a silent "restored 0 items".
 */
export function importCartJson(text: string, options: ImportOptions = {}): ImportedCart {
  const fallback = options.fallbackCurrency ?? 'USD'
  const trimmed = (text ?? '').replace(/^\uFEFF/, '').trim()
  if (!trimmed) throw new CartImportError('empty')

  let parsed: unknown
  try {
    parsed = JSON.parse(trimmed) as unknown
  } catch {
    throw new CartImportError('bad_json')
  }

  if (Array.isArray(parsed)) {
    const imported = fromItems(parsed, fallback)
    if (imported.itemCount === 0) throw new CartImportError('no_items')
    return imported
  }
  if (!isPlainObject(parsed)) throw new CartImportError('not_a_cart')

  let imported: ImportedCart
  if (isBackupDocument(parsed)) imported = fromBackup(parsed, fallback)
  else if (isExportDocument(parsed)) imported = fromExport(parsed, fallback)
  else if (isStoredCart(parsed)) imported = fromStored(parsed, fallback)
  else if (Array.isArray(parsed.items)) imported = fromItems(parsed.items, fallback)
  else throw new CartImportError('not_a_cart')

  if (imported.itemCount === 0) throw new CartImportError('no_items')
  return imported
}
