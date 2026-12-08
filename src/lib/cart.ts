import {
  clampPercent,
  percentFromPrices,
  priceAfterDiscount,
  roundMoney,
  type Currency,
  type ScanItem,
} from './parse'

export interface CartItem extends ScanItem {
  id: string
}

export interface CartState {
  currency: Currency
  target: number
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

function sameItem(a: ScanItem, b: ScanItem): boolean {
  return (
    a.name.trim().toLowerCase() === b.name.trim().toLowerCase() &&
    (a.unit ?? '') === (b.unit ?? '') &&
    Math.abs(a.listPrice - b.listPrice) < 0.001 &&
    Math.abs(a.price - b.price) < 0.001
  )
}

/** Adds scanned lines, folding exact duplicates into one row. */
export function addItems(
  items: CartItem[],
  incoming: ScanItem[],
  makeId: () => string = newId,
): CartItem[] {
  const next = items.map((item) => ({ ...item }))
  for (const raw of incoming) {
    if (!raw.name.trim()) continue
    const qty = Math.min(999, Math.max(1, Math.round(raw.qty || 1)))
    const candidate: ScanItem = { ...raw, qty }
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

