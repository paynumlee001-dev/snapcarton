/**
 * Currency conversion for the cart.
 *
 * The cart keeps every amount in won (`BASE_CURRENCY`): item prices and the
 * target. Switching the display currency only changes how those stored won
 * amounts are *shown*, so the amount a shopper typed or a receipt printed is
 * never overwritten, and flipping ₩ ↔ $ back and forth cannot drift.
 *
 * There is deliberately no exchange-rate API here. A silently fetched, possibly
 * stale rate is worse than a rate the shopper can see and correct, so the rate
 * lives in the cart state (default below), is edited in the cart card, and every
 * converted USD figure is marked "≈" with a "reference rate" note.
 */

import { roundMoney, type Currency, type ScanItem } from './parse'

/** The currency every cart amount is stored in. */
export const BASE_CURRENCY: Currency = 'KRW'

/**
 * Default won per US dollar: the Seoul 15:30 매매기준율 on 2026-12-08 (1,320.20),
 * rounded. It is a starting value for the reference rate, not a live quote — the
 * shopper can change it in the cart, and converted figures are always marked "≈".
 */
export const DEFAULT_KRW_PER_USD = 1320

/** Sane bounds for a typed reference rate; anything else falls back to the default. */
export const MIN_KRW_PER_USD = 100
export const MAX_KRW_PER_USD = 10000

export function isValidRate(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isFinite(value) &&
    value >= MIN_KRW_PER_USD &&
    value <= MAX_KRW_PER_USD
  )
}

/** A usable won-per-dollar rate: the given one when it makes sense, else the default. */
export function safeRate(value: unknown): number {
  return isValidRate(value) ? value : DEFAULT_KRW_PER_USD
}

/** Won per one unit of `currency`. */
export function rateFor(currency: Currency, krwPerUsd: number = DEFAULT_KRW_PER_USD): number {
  return currency === BASE_CURRENCY ? 1 : safeRate(krwPerUsd)
}

/**
 * Converts an amount between currencies and rounds it the way the target
 * currency is written: whole won, cents for USD.
 */
export function convertMoney(
  value: number,
  from: Currency,
  to: Currency,
  krwPerUsd: number = DEFAULT_KRW_PER_USD,
): number {
  const safe = Number.isFinite(value) ? value : 0
  if (from === to) return roundMoney(safe, to)
  const rate = safeRate(krwPerUsd)
  const won = from === 'USD' ? safe * rate : safe
  return roundMoney(to === 'USD' ? won / rate : won, to)
}

export interface ConvertedPrices {
  listPrice: number
  price: number
}

/**
 * Converts the two money fields of an item. The discount rate and quantity are
 * currency-independent and are left alone; rounding in the target currency can
 * only ever make the paid price equal to the regular price, never exceed it.
 */
export function convertItemFields(
  item: Pick<ScanItem, 'listPrice' | 'price'>,
  from: Currency,
  to: Currency,
  krwPerUsd: number = DEFAULT_KRW_PER_USD,
): ConvertedPrices {
  const listPrice = Math.max(0, convertMoney(item.listPrice, from, to, krwPerUsd))
  const price = Math.max(0, convertMoney(item.price, from, to, krwPerUsd))
  return { listPrice, price: Math.min(price, listPrice) }
}

/** A copy of the item with its money fields converted; the same item when nothing changes. */
export function convertItem<T extends ScanItem>(
  item: T,
  from: Currency,
  to: Currency,
  krwPerUsd: number = DEFAULT_KRW_PER_USD,
): T {
  if (from === to) return item
  return { ...item, ...convertItemFields(item, from, to, krwPerUsd) }
}
