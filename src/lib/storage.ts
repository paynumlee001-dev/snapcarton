import { DEFAULT_TARGET, type CartItem, type CartState } from './cart'
import { BASE_CURRENCY, DEFAULT_KRW_PER_USD, convertItem, convertMoney, safeRate } from './currency'
import { normalizeItem, type Currency } from './parse'
import { LANG_STORAGE_KEY, type Lang } from './i18n'

/**
 * v2 stores the cart in won with a display currency and a reference rate.
 * v1 stored the amounts in whatever currency was selected at the time, which is
 * why a currency switch used to change only the symbol — those carts are
 * migrated on load (see `fromLegacy`).
 */
const CART_KEY = 'snapcarton.cart.v2'
const LEGACY_CART_KEY = 'snapcarton.cart.v1'
/** The keys themselves, for callers that read a downloaded backup back in. */
export const CART_STORAGE_KEY = CART_KEY
export const LEGACY_CART_STORAGE_KEY = LEGACY_CART_KEY
const API_KEY_STORAGE = 'snapcarton.xai-key.v1'
/**
 * Whatever this browser held when a cart could not be read. It is written
 * before the app saves anything, so the next `saveCart` can never be the last
 * copy of the shopper's data.
 */
export const BACKUP_STORAGE_KEY = 'snapcarton.cart.backup.v1'
const BACKUP_KEY = BACKUP_STORAGE_KEY

/** The schema this build writes; a cart labelled higher came from a newer build. */
const SCHEMA_VERSION = 2
/** Same ceiling as a scan: no cart can hold more lines than one scan can produce. */
const MAX_STORED_ITEMS = 200
/** Old corrupt records are kept too, but a runaway list must not fill storage. */
const MAX_BACKUP_ENTRIES = 10

function safeGet(key: string): string | null {
  try {
    return window.localStorage.getItem(key)
  } catch {
    return null
  }
}

function safeSet(key: string, value: string | null): void {
  try {
    if (value === null) window.localStorage.removeItem(key)
    else window.localStorage.setItem(key, value)
  } catch {
    /* storage can be blocked (private mode); the app still works in memory */
  }
}

export function loadLang(): Lang {
  const stored = safeGet(LANG_STORAGE_KEY)
  if (stored === 'ko' || stored === 'en') return stored
  const nav = typeof navigator !== 'undefined' ? navigator.language.toLowerCase() : ''
  return nav.startsWith('ko') ? 'ko' : 'en'
}

export function saveLang(lang: Lang): void {
  safeSet(LANG_STORAGE_KEY, lang)
}

function isCurrency(value: unknown): value is Currency {
  return value === 'KRW' || value === 'USD'
}

interface StoredItem extends CartItem {
  id: string
}

interface ItemsRead {
  items: StoredItem[]
  /** Lines in storage that could not be turned into a cart line. */
  dropped: number
  /** Lines the stored list claimed to hold. */
  total: number
  /** The `items` field was there but was not a list. */
  invalid: boolean
}

/** Reads the item list of either stored shape; `currency` is the currency the amounts are in. */
function readItems(raw: unknown, currency: Currency): ItemsRead {
  const items: StoredItem[] = []
  if (raw === undefined || raw === null) return { items, dropped: 0, total: 0, invalid: false }
  if (!Array.isArray(raw)) return { items, dropped: 0, total: 0, invalid: true }

  let dropped = 0
  for (const entry of raw.slice(0, MAX_STORED_ITEMS)) {
    if (!entry || typeof entry !== 'object') {
      dropped += 1
      continue
    }
    const normalized = normalizeItem(entry, currency)
    if (!normalized) {
      dropped += 1
      continue
    }
    const record = entry as { id?: unknown; approx?: unknown }
    const item: StoredItem = {
      ...normalized,
      id: typeof record.id === 'string' ? record.id : `restored_${items.length}`,
    }
    if (record.approx === true) item.approx = true
    items.push(item)
  }
  // Lines past the ceiling are skipped as well, and would be lost on the next save.
  dropped += Math.max(0, raw.length - MAX_STORED_ITEMS)
  return { items, dropped, total: raw.length, invalid: false }
}

function readTarget(raw: unknown): number | null {
  return typeof raw === 'number' && Number.isFinite(raw) && raw >= 0 ? raw : null
}

interface ConvertedCart {
  cart: CartState
  droppedItems: number
  totalItems: number
  itemsInvalid: boolean
}

/** v2: amounts already in won. */
function fromCurrent(parsed: Record<string, unknown>): ConvertedCart {
  const currency: Currency = isCurrency(parsed.currency) ? parsed.currency : 'USD'
  const rate = safeRate(parsed.rate ?? DEFAULT_KRW_PER_USD)
  const read = readItems(parsed.items, BASE_CURRENCY)
  return {
    cart: {
      currency,
      rate,
      target:
        readTarget(parsed.target) ??
        convertMoney(DEFAULT_TARGET[currency], currency, BASE_CURRENCY, rate),
      items: read.items,
    },
    droppedItems: read.dropped,
    totalItems: read.total,
    itemsInvalid: read.invalid,
  }
}

/**
 * v1: amounts are in `currency`. Converting each line to won keeps what was on
 * screen exactly what is on screen after the upgrade; a USD line is marked
 * approximate because its won value comes from the reference rate.
 */
function fromLegacy(parsed: Record<string, unknown>): ConvertedCart {
  const currency: Currency = isCurrency(parsed.currency) ? parsed.currency : 'USD'
  const rate = DEFAULT_KRW_PER_USD
  const approx = currency === BASE_CURRENCY ? {} : { approx: true }
  const target = readTarget(parsed.target) ?? DEFAULT_TARGET[currency]
  const read = readItems(parsed.items, currency)
  return {
    cart: {
      currency,
      rate,
      target: convertMoney(target, currency, BASE_CURRENCY, rate),
      items: read.items.map((item) => ({
        ...convertItem(item, currency, BASE_CURRENCY, rate),
        ...approx,
      })),
    },
    droppedItems: read.dropped,
    totalItems: read.total,
    itemsInvalid: read.invalid,
  }
}

/* ---------- Corruption reports and backups ---------- */

export type StorageIssueCode =
  /** The stored text is not JSON at all. */
  | 'corrupt_json'
  /** JSON, but not a cart object (a list, a string, `null`…). */
  | 'unexpected_shape'
  /** Written by a newer SnapCartOn whose shape this build does not know. */
  | 'newer_schema'
  /** Readable as a cart, but some lines could not be read and were skipped. */
  | 'partial_items'

/** What was wrong with one storage key, and what it held. */
interface IssueDetail {
  code: StorageIssueCode
  key: string
  legacy: boolean
  raw: string
  droppedItems: number
  totalItems: number
}

/** The report the UI shows: what happened, and whether a cart could be recovered. */
export interface StorageIssue {
  code: StorageIssueCode
  /** Storage key the problem was found under. */
  key: string
  /** true when the copy was a pre-v2 cart. */
  legacy: boolean
  /** Lines that could not be read, when the rest of the cart survived. */
  droppedItems: number
  /** Lines the stored list claimed to hold. */
  totalItems: number
  /** true when the shopper still has a cart to look at. */
  recovered: boolean
  /** true when the cart shown came from the older (v1) copy because this one was unusable. */
  viaLegacy: boolean
  /** When the original was copied aside; null when it could not be saved. */
  savedAt: string | null
}

/**
 * Why a raw copy was kept: one of the repair reasons, or a cart that a restore
 * from a file was about to replace (`replaced_by_import`).
 */
export type BackupReason = StorageIssueCode | 'replaced_by_import'

export interface BackupEntry {
  /** Storage key the text came from. */
  key: string
  reason: BackupReason
  /** The exact string that was in localStorage, byte for byte. */
  raw: string
}

export interface BackupRecord {
  version: 1
  savedAt: string
  entries: BackupEntry[]
}

export interface CartLoadResult {
  cart: CartState | null
  /** Set when this load had to repair or skip something. */
  issue: StorageIssue | null
  /** The backup now in storage, if this load or an earlier one left one behind. */
  backup: BackupRecord | null
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

interface StoredRead {
  cart: CartState | null
  issue: IssueDetail | null
}

/**
 * Reads one key and says what was wrong with it. A cart that could be read
 * even partly is returned; a shape we cannot trust is not.
 */
function readStoredCart(key: string, legacy: boolean): StoredRead {
  const raw = safeGet(key)
  if (raw === null || raw.trim() === '') return { cart: null, issue: null }

  const broken = (code: StorageIssueCode, extra: Partial<IssueDetail> = {}): StoredRead => ({
    cart: null,
    issue: { code, key, legacy, raw, droppedItems: 0, totalItems: 0, ...extra },
  })

  let parsed: unknown
  try {
    parsed = JSON.parse(raw) as unknown
  } catch {
    return broken('corrupt_json')
  }
  if (!isPlainObject(parsed)) return broken('unexpected_shape')

  const version = (parsed as Record<string, unknown>).version
  if (typeof version === 'number' && Number.isFinite(version) && version > SCHEMA_VERSION) {
    return broken('newer_schema')
  }

  const converted = legacy ? fromLegacy(parsed) : fromCurrent(parsed)
  const issueFor = (code: StorageIssueCode): IssueDetail => ({
    code,
    key,
    legacy,
    raw,
    droppedItems: converted.droppedItems,
    totalItems: converted.totalItems,
  })

  if (converted.itemsInvalid) return { cart: converted.cart, issue: issueFor('unexpected_shape') }
  if (converted.droppedItems > 0) return { cart: converted.cart, issue: issueFor('partial_items') }
  return { cart: converted.cart, issue: null }
}

/** Reads the stored backup, tolerating a damaged one (it is only a safety net). */
export function readBackup(): BackupRecord | null {
  const raw = safeGet(BACKUP_KEY)
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as unknown
    if (!isPlainObject(parsed) || !Array.isArray(parsed.entries)) return null
    const entries: BackupEntry[] = []
    for (const entry of parsed.entries) {
      if (!isPlainObject(entry)) continue
      if (typeof entry.key !== 'string' || typeof entry.raw !== 'string') continue
      entries.push({
        key: entry.key,
        reason: typeof entry.reason === 'string' ? (entry.reason as BackupReason) : 'corrupt_json',
        raw: entry.raw,
      })
    }
    if (entries.length === 0) return null
    return {
      version: 1,
      savedAt: typeof parsed.savedAt === 'string' ? parsed.savedAt : new Date(0).toISOString(),
      entries,
    }
  } catch {
    return null
  }
}

/**
 * Copies the unreadable text aside before anything can overwrite it. The same
 * text is never stored twice; a newer problem is added and the oldest records
 * fall off the end so the list cannot grow without bound.
 */
function writeBackup(entries: BackupEntry[], now: Date): BackupRecord | null {
  const existing = readBackup()
  const merged = existing ? [...existing.entries] : []
  for (const entry of entries) {
    const same = merged.findIndex((held) => held.key === entry.key && held.raw === entry.raw)
    if (same !== -1) continue
    merged.push(entry)
  }
  const kept = merged.slice(-MAX_BACKUP_ENTRIES)

  // Nothing new: keep the original time, so the notice does not look fresh.
  const unchanged =
    existing !== null &&
    kept.length === existing.entries.length &&
    kept.every(
      (entry, index) =>
        entry.key === existing.entries[index]?.key && entry.raw === existing.entries[index]?.raw,
    )
  if (existing && unchanged) return existing

  const record: BackupRecord = { version: 1, savedAt: now.toISOString(), entries: kept }
  try {
    window.localStorage.setItem(BACKUP_KEY, JSON.stringify(record))
  } catch {
    return existing
  }
  return record
}

export function clearBackup(): void {
  safeSet(BACKUP_KEY, null)
}

/**
 * Keeps the cart this browser holds before an import replaces it. It goes into
 * the same backup list a repair uses (same ceiling, same duplicate rule), so
 * restoring a file can never be the last copy of the shopper's own cart, and
 * the notice that offers the backup download keeps working as it does today.
 */
export function backupCartBeforeReplace(state: CartState, now: Date = new Date()): BackupRecord | null {
  const raw = JSON.stringify({ ...state, version: 2 })
  return writeBackup([{ key: CART_KEY, reason: 'replaced_by_import', raw }], now)
}

/** A file name the shopper can recognise: `snapcarton-cart-backup-20261212-1604.json`. */
export function backupFileName(now: Date = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, '0')
  return [
    'snapcarton-cart-backup',
    `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`,
    `${pad(now.getHours())}${pad(now.getMinutes())}`,
  ].join('-') + '.json'
}

function parsedOrNull(raw: string): unknown {
  try {
    return JSON.parse(raw) as unknown
  } catch {
    return null
  }
}

/**
 * The downloaded file keeps the raw text exactly and adds the parsed value when
 * there is one, so the old cart can be read by a human or fed back in later.
 */
export function backupFileContents(record: BackupRecord): string {
  return JSON.stringify(
    {
      app: 'SnapCartOn',
      kind: 'cart-storage-backup',
      version: record.version,
      savedAt: record.savedAt,
      note: 'Original localStorage text, kept before SnapCartOn repaired or replaced it.',
      entries: record.entries.map((entry) => ({
        key: entry.key,
        reason: entry.reason,
        raw: entry.raw,
        data: parsedOrNull(entry.raw),
      })),
    },
    null,
    2,
  )
}

/**
 * Loads the cart and reports what had to be repaired. The raw text is copied to
 * the backup key here, during the first render, before `saveCart` can write
 * over what this browser held.
 */
export function loadCartReport(now: Date = new Date()): CartLoadResult {
  const current = readStoredCart(CART_KEY, false)
  const issues: IssueDetail[] = []
  if (current.issue) issues.push(current.issue)

  let cart = current.cart
  let legacyCart = false
  if (!cart) {
    const legacy = readStoredCart(LEGACY_CART_KEY, true)
    if (legacy.issue) issues.push(legacy.issue)
    cart = legacy.cart
    legacyCart = cart !== null
  }

  const primary = issues[0] ?? null
  let backup = readBackup()
  if (issues.length > 0) {
    // Only a write that went through counts as kept: an older backup does not
    // hold this text, so falling back to it would overstate what was saved.
    backup = writeBackup(
      issues.map((issue) => ({ key: issue.key, reason: issue.code, raw: issue.raw })),
      now,
    )
  }

  return {
    cart,
    issue: primary
      ? {
          code: primary.code,
          key: primary.key,
          legacy: primary.legacy,
          droppedItems: primary.droppedItems,
          totalItems: primary.totalItems,
          recovered: cart !== null,
          // The older copy is only a stand-in when the problem is somewhere else.
          viaLegacy: legacyCart && primary.key !== LEGACY_CART_KEY,
          savedAt: backup?.savedAt ?? null,
        }
      : null,
    backup,
  }
}

/** The cart alone, for callers that do not show a repair notice. */
export function loadCart(): CartState | null {
  return loadCartReport().cart
}

export function saveCart(state: CartState): void {
  try {
    safeSet(CART_KEY, JSON.stringify({ ...state, version: 2 }))
  } catch {
    /* ignore quota errors */
  }
}

export function loadApiKey(): string {
  return safeGet(API_KEY_STORAGE)?.trim() ?? ''
}

export function saveApiKey(key: string | null): void {
  const trimmed = key?.trim() ?? ''
  safeSet(API_KEY_STORAGE, trimmed ? trimmed : null)
}
