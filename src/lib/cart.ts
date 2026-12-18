import {
  clampPercent,
  percentFromPrices,
  priceAfterDiscount,
  roundMoney,
  toNumber,
  type Currency,
  type ScanItem,
} from './parse'
import { BASE_CURRENCY, DEFAULT_KRW_PER_USD, convertItem, convertItemFields, convertMoney, safeRate } from './currency'

export interface CartItem extends ScanItem {
  id: string
  /**
   * true when the stored won amounts were derived from a foreign-currency price
   * at the reference rate, so the UI can mark them "≈" instead of pretending
   * they are the exact amount that was entered.
   */
  approx?: boolean
}

/**
 * The cart is stored in won: `items` prices and `target` are KRW amounts, and
 * `currency` + `rate` only decide how they are displayed. That way switching the
 * display currency converts what is on screen without touching the data.
 */
export interface CartState {
  /** Currency the cart is shown in. */
  currency: Currency
  /** Target in won; the shopper types it in `currency`. */
  target: number
  /** Won per US dollar used for every conversion in this cart. */
  rate: number
  items: CartItem[]
}

export const DEFAULT_TARGET: Record<Currency, number> = {
  KRW: 50000,
  USD: 50,
}

export const TARGET_PRESETS: Record<Currency, number[]> = {
  KRW: [30000, 50000, 70000, 100000],
  USD: [25, 50, 80, 100],
}

export function newId(): string {
  const cryptoObj = globalThis.crypto
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') return cryptoObj.randomUUID()
  return `i_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`
}

/** An empty cart whose target is the usual amount for `currency`, stored in won. */
export function defaultCart(currency: Currency = 'USD', rate: number = DEFAULT_KRW_PER_USD): CartState {
  const safe = safeRate(rate)
  return {
    currency,
    rate: safe,
    target: convertMoney(DEFAULT_TARGET[currency], currency, BASE_CURRENCY, safe),
    items: [],
  }
}

function sameItem(a: ScanItem, b: ScanItem): boolean {
  return (
    a.name.trim().toLowerCase() === b.name.trim().toLowerCase() &&
    (a.unit ?? '') === (b.unit ?? '') &&
    Math.abs(a.listPrice - b.listPrice) < 0.001 &&
    Math.abs(a.price - b.price) < 0.001
  )
}

/**
 * Adds lines that are already in the cart's stored currency, folding exact
 * duplicates into one row. Callers that have a foreign-currency source convert
 * first (see `addScannedItems` / `addManualItems`).
 */
export function addItems(
  items: CartItem[],
  incoming: readonly (ScanItem & { approx?: boolean })[],
  makeId: () => string = newId,
): CartItem[] {
  const next = items.map((item) => ({ ...item }))
  for (const raw of incoming) {
    if (!raw.name.trim()) continue
    const qty = Math.min(999, Math.max(1, Math.round(raw.qty || 1)))
    const candidate = { ...raw, qty }
    const existing = next.find((item) => sameItem(item, candidate))
    if (existing) {
      existing.qty = Math.min(999, existing.qty + qty)
    } else {
      next.push({ ...candidate, id: makeId() })
    }
  }
  return next
}

export function setQty(items: CartItem[], id: string, qty: number): CartItem[] {
  if (qty < 1) return removeItem(items, id)
  return items.map((item) => (item.id === id ? { ...item, qty: Math.min(999, Math.round(qty)) } : item))
}

export function removeItem(items: CartItem[], id: string): CartItem[] {
  return items.filter((item) => item.id !== id)
}

export function clearItems(): CartItem[] {
  return []
}

/**
 * Applies an edit to one line and keeps list price, discount percent and paid
 * price consistent: whichever two the shopper typed, the third is derived.
 */
export function updateItemFields(
  item: CartItem,
  patch: Partial<ScanItem>,
  currency: Currency,
): CartItem {
  const next: CartItem = { ...item }

  if (patch.name !== undefined) {
    const name = patch.name.replace(/\s+/g, ' ').trim()
    if (name) next.name = name.slice(0, 120)
  }
  if (patch.unit !== undefined) next.unit = patch.unit ? patch.unit.trim().slice(0, 24) : null
  if (patch.qty !== undefined) next.qty = Math.min(999, Math.max(1, Math.round(patch.qty || 1)))

  const listChanged = patch.listPrice !== undefined && Number.isFinite(patch.listPrice) && patch.listPrice > 0
  const percentChanged = patch.discountPercent !== undefined && Number.isFinite(patch.discountPercent)
  const priceChanged = patch.price !== undefined && Number.isFinite(patch.price) && patch.price >= 0

  if (listChanged) next.listPrice = roundMoney(patch.listPrice as number, currency)

  if (priceChanged && !listChanged && !percentChanged) {
    const price = roundMoney(patch.price as number, currency)
    next.price = Math.min(price, next.listPrice)
    next.discountPercent = next.price < next.listPrice ? percentFromPrices(next.listPrice, next.price) : 0
    return next
  }

  if (percentChanged) next.discountPercent = clampPercent(patch.discountPercent as number)

  if (listChanged || percentChanged) {
    next.price = priceAfterDiscount(next.listPrice, next.discountPercent, currency)
    if (priceChanged && !percentChanged) {
      next.price = Math.min(roundMoney(patch.price as number, currency), next.listPrice)
      next.discountPercent =
        next.price < next.listPrice ? percentFromPrices(next.listPrice, next.price) : 0
    }
  } else if (priceChanged) {
    next.price = Math.min(roundMoney(patch.price as number, currency), next.listPrice)
    next.discountPercent = next.price < next.listPrice ? percentFromPrices(next.listPrice, next.price) : 0
  }

  if (next.price > next.listPrice) {
    next.price = next.listPrice
    next.discountPercent = 0
  }

  return next
}

export interface CartTotals {
  rows: number
  units: number
  paid: number
  list: number
  savings: number
  savingsPercent: number
}

export function cartTotals(items: readonly ScanItem[], currency: Currency = 'USD'): CartTotals {
  let paid = 0
  let list = 0
  let units = 0
  for (const item of items) {
    const qty = Number.isFinite(item.qty) && item.qty > 0 ? item.qty : 0
    paid += item.price * qty
    list += item.listPrice * qty
    units += qty
  }
  const savings = Math.max(0, list - paid)
  return {
    rows: items.length,
    units,
    paid: roundMoney(paid, currency),
    list: roundMoney(list, currency),
    savings: roundMoney(savings, currency),
    savingsPercent: list > 0 ? Math.round((savings / list) * 1000) / 10 : 0,
  }
}

export interface TargetProgress {
  /** 0–100, capped so the bar never overflows. */
  percent: number
  /** How much is still missing to reach the target. */
  remaining: number
  /** How much the cart is over the target. */
  over: number
  reached: boolean
  active: boolean
}

export function targetProgress(paid: number, target: number): TargetProgress {
  const safePaid = Number.isFinite(paid) ? Math.max(0, paid) : 0
  if (!Number.isFinite(target) || target <= 0) {
    return { percent: 0, remaining: 0, over: 0, reached: false, active: false }
  }
  const ratio = safePaid / target
  return {
    percent: Math.round(Math.min(100, ratio * 100) * 10) / 10,
    remaining: Math.max(0, Math.round((target - safePaid) * 100) / 100),
    over: Math.max(0, Math.round((safePaid - target) * 100) / 100),
    reached: safePaid >= target,
    active: true,
  }
}

/* ---------- Display currency ---------- */

/** One item as it should be shown in `currency`. */
export function displayItem(item: CartItem, currency: Currency, rate: number): CartItem {
  if (currency === BASE_CURRENCY) return item
  return { ...item, ...convertItemFields(item, BASE_CURRENCY, currency, rate) }
}

export interface DisplayCart {
  /** Currency to show amounts in. */
  currency: Currency
  /** Won per US dollar used for the conversion. */
  rate: number
  /** Target in the display currency. */
  target: number
  /** Items with their money fields in the display currency. */
  items: CartItem[]
  /** true when at least one amount on screen comes from a reference-rate conversion. */
  converted: boolean
}

/**
 * Everything the UI (and an export) needs to show the cart in its display
 * currency. The stored state is left untouched.
 */
export function displayCart(state: CartState): DisplayCart {
  const rate = safeRate(state.rate)
  return {
    currency: state.currency,
    rate,
    target: displayTarget(state),
    items: state.items.map((item) => displayItem(item, state.currency, rate)),
    converted:
      state.currency !== BASE_CURRENCY || state.items.some((item) => item.approx === true),
  }
}

/** The cart target converted into the display currency. */
export function displayTarget(state: Pick<CartState, 'target' | 'currency' | 'rate'>): number {
  return convertMoney(state.target, BASE_CURRENCY, state.currency, safeRate(state.rate))
}

/** A target the shopper typed in the display currency, stored in won. */
export function targetFromDisplay(value: number, currency: Currency, rate: number): number {
  return convertMoney(value, currency, BASE_CURRENCY, safeRate(rate))
}

/** Changes only how the cart is shown; the stored amounts stay as they are. */
export function setDisplayCurrency(state: CartState, currency: Currency): CartState {
  return state.currency === currency ? state : { ...state, currency }
}

export function setRate(state: CartState, rate: number): CartState {
  return { ...state, rate: safeRate(rate) }
}

/**
 * Adds scanned lines. The receipt's currency decides how they are stored (won),
 * the cart switches to that currency for display, and a foreign price is marked
 * approximate so it is shown with "≈".
 */
export function addScannedItems(
  state: CartState,
  incoming: readonly ScanItem[],
  resultCurrency: Currency,
  makeId: () => string = newId,
): CartState {
  const rate = safeRate(state.rate)
  const approx = resultCurrency === BASE_CURRENCY ? {} : { approx: true }
  const converted = incoming.map((item) => ({
    ...convertItem(item, resultCurrency, BASE_CURRENCY, rate),
    ...approx,
  }))
  return {
    ...state,
    currency: resultCurrency,
    items: addItems(state.items, converted, makeId),
  }
}

/** Adds a line the shopper typed in the display currency, stored in won. */
export function addManualItems(
  state: CartState,
  incoming: readonly ScanItem[],
  makeId: () => string = newId,
): CartState {
  const rate = safeRate(state.rate)
  const approx = state.currency === BASE_CURRENCY ? {} : { approx: true }
  const converted = incoming.map((item) => ({
    ...convertItem(item, state.currency, BASE_CURRENCY, rate),
    ...approx,
  }))
  return { ...state, items: addItems(state.items, converted, makeId) }
}

/**
 * Edits one line. The patch is in the display currency (that is what the shopper
 * typed into), so it is applied to the shown values and the result is converted
 * back to won. A price edit in KRW makes the stored amount exact again.
 */
export function updateCartItem(state: CartState, id: string, patch: Partial<ScanItem>): CartState {
  if (Object.keys(patch).length === 0) return state
  const rate = safeRate(state.rate)
  const priceEdited =
    patch.listPrice !== undefined || patch.price !== undefined || patch.discountPercent !== undefined

  return {
    ...state,
    items: state.items.map((item) => {
      if (item.id !== id) return item
      const shown = displayItem(item, state.currency, rate)
      const edited = updateItemFields(shown, patch, state.currency)
      const stored = convertItem(edited, state.currency, BASE_CURRENCY, rate)
      const next: CartItem = { ...item, ...stored, id: item.id }
      if (priceEdited) next.approx = state.currency !== BASE_CURRENCY
      return next
    }),
  }
}

/* ---------- Hand-entered items ---------- */

export interface ManualItemDraft {
  name: string
  price: string
  pct: string
  qty: string
}

export type ManualItemError = 'name' | 'price' | 'percent' | 'qty'

export type ManualItemParseResult =
  | { ok: true; item: ScanItem }
  | { ok: false; error: ManualItemError }

export const MANUAL_NAME_MAX = 120
export const MAX_QTY = 999

/**
 * Reads the hand-entry form into a cart line in the display currency.
 * An empty quantity means one and an empty discount means none; anything else
 * that cannot be read is reported back so the form can say what is wrong
 * instead of quietly doing nothing.
 */
export function parseManualItem(
  draft: ManualItemDraft,
  currency: Currency,
): ManualItemParseResult {
  const name = draft.name.replace(/\s+/g, ' ').trim().slice(0, MANUAL_NAME_MAX)
  if (!name) return { ok: false, error: 'name' }

  const parsedPrice = toNumber(draft.price)
  if (parsedPrice === null || parsedPrice <= 0) return { ok: false, error: 'price' }
  const listPrice = roundMoney(parsedPrice, currency)
  if (!(listPrice > 0)) return { ok: false, error: 'price' }

  let discountPercent = 0
  if (draft.pct.trim() !== '') {
    const pct = toNumber(draft.pct)
    if (pct === null || pct < 0 || pct > 100) return { ok: false, error: 'percent' }
    discountPercent = pct
  }

  let qty = 1
  if (draft.qty.trim() !== '') {
    const parsedQty = toNumber(draft.qty)
    if (parsedQty === null || parsedQty < 1) return { ok: false, error: 'qty' }
    qty = Math.min(MAX_QTY, Math.round(parsedQty))
  }

  return {
    ok: true,
    item: {
      name,
      qty,
      unit: null,
      listPrice,
      discountPercent,
      price: discountPercent > 0 ? priceAfterDiscount(listPrice, discountPercent, currency) : listPrice,
    },
  }
}

export interface ManualPricePreview {
  listPrice: number
  discountPercent: number
  price: number
}

/**
 * The paid price the hand-entry form would add, shown while typing. Null until
 * there is a usable price and discount.
 */
export function previewManualPrice(
  priceText: string,
  pctText: string,
  currency: Currency,
): ManualPricePreview | null {
  const parsedPrice = toNumber(priceText)
  if (parsedPrice === null || parsedPrice <= 0) return null
  const listPrice = roundMoney(parsedPrice, currency)
  if (!(listPrice > 0)) return null

  let discountPercent = 0
  if (pctText.trim() !== '') {
    const pct = toNumber(pctText)
    if (pct === null || pct < 0 || pct > 100) return null
    discountPercent = pct
  }

  return {
    listPrice,
    discountPercent,
    price: discountPercent > 0 ? priceAfterDiscount(listPrice, discountPercent, currency) : listPrice,
  }
}
