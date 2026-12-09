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
const API_KEY_STORAGE = 'snapcarton.xai-key.v1'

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

/** Reads the item list of either stored shape; `currency` is the currency the amounts are in. */
function readItems(raw: unknown, currency: Currency): StoredItem[] {
  const items: StoredItem[] = []
  if (!Array.isArray(raw)) return items
  for (const entry of raw.slice(0, 200)) {
    if (!entry || typeof entry !== 'object') continue
    const normalized = normalizeItem(entry, currency)
    if (!normalized) continue
    const record = entry as { id?: unknown; approx?: unknown }
    const item: StoredItem = {
      ...normalized,
      id: typeof record.id === 'string' ? record.id : `restored_${items.length}`,
    }
    if (record.approx === true) item.approx = true
    items.push(item)
  }
  return items
}

function readTarget(raw: unknown): number | null {
  return typeof raw === 'number' && Number.isFinite(raw) && raw >= 0 ? raw : null
}

/** v2: amounts already in won. */
function fromCurrent(parsed: Record<string, unknown>): CartState {
  const currency: Currency = isCurrency(parsed.currency) ? parsed.currency : 'USD'
  const rate = safeRate(parsed.rate ?? DEFAULT_KRW_PER_USD)
  return {
    currency,
    rate,
    target:
      readTarget(parsed.target) ??
      convertMoney(DEFAULT_TARGET[currency], currency, BASE_CURRENCY, rate),
    items: readItems(parsed.items, BASE_CURRENCY),
  }
}

/**
 * v1: amounts are in `currency`. Converting each line to won keeps what was on
 * screen exactly what is on screen after the upgrade; a USD line is marked
 * approximate because its won value comes from the reference rate.
 */
function fromLegacy(parsed: Record<string, unknown>): CartState {
  const currency: Currency = isCurrency(parsed.currency) ? parsed.currency : 'USD'
  const rate = DEFAULT_KRW_PER_USD
  const approx = currency === BASE_CURRENCY ? {} : { approx: true }
  const target = readTarget(parsed.target) ?? DEFAULT_TARGET[currency]
  return {
    currency,
    rate,
    target: convertMoney(target, currency, BASE_CURRENCY, rate),
    items: readItems(parsed.items, currency).map((item) => ({
      ...convertItem(item, currency, BASE_CURRENCY, rate),
      ...approx,
    })),
  }
}

function readCart(key: string, convert: (parsed: Record<string, unknown>) => CartState): CartState | null {
  const raw = safeGet(key)
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as unknown
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null
    return convert(parsed as Record<string, unknown>)
  } catch {
    return null
  }
}

export function loadCart(): CartState | null {
  return readCart(CART_KEY, fromCurrent) ?? readCart(LEGACY_CART_KEY, fromLegacy)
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
