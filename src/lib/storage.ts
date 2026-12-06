import { DEFAULT_TARGET, type CartItem, type CartState } from './cart'
import { normalizeItem, type Currency } from './parse'
import { LANG_STORAGE_KEY, type Lang } from './i18n'

const CART_KEY = 'snapcarton.cart.v1'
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

export function loadCart(): CartState | null {
  const raw = safeGet(CART_KEY)
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as Partial<CartState> | null
    if (!parsed || typeof parsed !== 'object') return null
    const currency: Currency = isCurrency(parsed.currency) ? parsed.currency : 'USD'

    const items: CartItem[] = []
    if (Array.isArray(parsed.items)) {
      for (const entry of parsed.items.slice(0, 200)) {
        if (!entry || typeof entry !== 'object') continue
        const normalized = normalizeItem(entry, currency)
        if (!normalized) continue
        const id = typeof (entry as { id?: unknown }).id === 'string' ? (entry as { id: string }).id : null
        items.push({ ...normalized, id: id ?? `restored_${items.length}` })
      }
    }

    const target =
      typeof parsed.target === 'number' && Number.isFinite(parsed.target) && parsed.target >= 0
        ? parsed.target
        : DEFAULT_TARGET[currency]

    return { currency, target, items }
  } catch {
    return null
  }
}

export function saveCart(state: CartState): void {
  try {
    safeSet(CART_KEY, JSON.stringify({ ...state, version: 1 }))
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
