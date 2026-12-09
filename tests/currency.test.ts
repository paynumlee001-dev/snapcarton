import { describe, expect, it } from 'vitest'
import {
  BASE_CURRENCY,
  DEFAULT_KRW_PER_USD,
  MAX_KRW_PER_USD,
  MIN_KRW_PER_USD,
  convertItem,
  convertItemFields,
  convertMoney,
  isValidRate,
  rateFor,
  safeRate,
} from '../src/lib/currency'
import { formatApproxMoney } from '../src/lib/format'
import type { ScanItem } from '../src/lib/parse'

describe('the reference rate', () => {
  it('keeps won as the base currency and ships a documented default rate', () => {
    expect(BASE_CURRENCY).toBe('KRW')
    expect(DEFAULT_KRW_PER_USD).toBe(1320)
    expect(rateFor('KRW')).toBe(1)
    expect(rateFor('USD')).toBe(DEFAULT_KRW_PER_USD)
  })

  it('accepts a plausible rate and replaces anything else with the default', () => {
    expect(isValidRate(1450)).toBe(true)
    expect(isValidRate(MIN_KRW_PER_USD)).toBe(true)
    expect(isValidRate(MAX_KRW_PER_USD)).toBe(true)
    expect(isValidRate(MAX_KRW_PER_USD + 1)).toBe(false)
    expect(isValidRate(0)).toBe(false)
    expect(isValidRate(Number.NaN)).toBe(false)
    expect(isValidRate('1320')).toBe(false)

    expect(safeRate(1450)).toBe(1450)
    expect(safeRate(0)).toBe(DEFAULT_KRW_PER_USD)
    expect(safeRate(undefined)).toBe(DEFAULT_KRW_PER_USD)
    expect(safeRate('nonsense')).toBe(DEFAULT_KRW_PER_USD)
  })

  it('falls back to the default rate instead of dividing by a broken one', () => {
    expect(convertMoney(1, 'USD', 'KRW', 0)).toBe(DEFAULT_KRW_PER_USD)
    expect(convertMoney(1, 'USD', 'KRW', Number.NaN)).toBe(DEFAULT_KRW_PER_USD)
    expect(convertMoney(DEFAULT_KRW_PER_USD, 'KRW', 'USD', 0)).toBe(1)
  })
})

describe('convertMoney', () => {
  it('converts between won and dollars at the given rate', () => {
    expect(convertMoney(12000, 'KRW', 'USD', 1320)).toBe(9.09)
    expect(convertMoney(4.49, 'USD', 'KRW', 1320)).toBe(5927)
    expect(convertMoney(50000, 'KRW', 'USD', 1450)).toBe(34.48)
    expect(convertMoney(34.48, 'USD', 'KRW', 1450)).toBe(49996)
  })

  it('honours a rate the shopper changed', () => {
    expect(convertMoney(12000, 'KRW', 'USD', 1200)).toBe(10)
    expect(convertMoney(10, 'USD', 'KRW', 1200)).toBe(12000)
  })

  it('rounds the way each currency is written', () => {
    expect(convertMoney(1234.4, 'KRW', 'KRW')).toBe(1234)
    expect(convertMoney(1234.6, 'KRW', 'KRW')).toBe(1235)
    expect(convertMoney(4.999, 'USD', 'USD')).toBe(5)
    expect(convertMoney(0.001, 'USD', 'KRW')).toBe(1)
  })

  it('treats bad input as zero', () => {
    expect(convertMoney(Number.NaN, 'KRW', 'USD')).toBe(0)
    expect(convertMoney(Number.POSITIVE_INFINITY, 'USD', 'KRW')).toBe(0)
  })
})

describe('convertItemFields', () => {
  it('converts both money fields and never lets the paid price pass the regular one', () => {
    expect(convertItemFields({ listPrice: 7907, price: 6323 }, 'KRW', 'USD', 1320)).toEqual({
      listPrice: 5.99,
      price: 4.79,
    })
    // Negatives are clamped to zero instead of producing a nonsense row.
    expect(convertItemFields({ listPrice: -5, price: -10 }, 'KRW', 'USD', 1320)).toEqual({
      listPrice: 0,
      price: 0,
    })
  })
})

describe('convertItem', () => {
  const item: ScanItem = {
    name: '우유',
    qty: 2,
    unit: '900ml',
    listPrice: 2980,
    discountPercent: 40,
    price: 1788,
  }

  it('keeps name, quantity, unit and discount while the money moves', () => {
    const usd = convertItem(item, 'KRW', 'USD', 1320)
    expect(usd).toEqual({
      name: '우유',
      qty: 2,
      unit: '900ml',
      listPrice: 2.26,
      discountPercent: 40,
      price: 1.35,
    })
    expect(usd.discountPercent).toBe(item.discountPercent)
  })

  it('returns the same item when no conversion is needed', () => {
    expect(convertItem(item, 'KRW', 'KRW', 1320)).toBe(item)
  })
})

describe('formatApproxMoney', () => {
  it('marks a converted figure so it cannot be read as the charged amount', () => {
    expect(formatApproxMoney(9.09, 'USD', true)).toBe('≈ $9.09')
    expect(formatApproxMoney(9.09, 'USD', false)).toBe('$9.09')
    expect(formatApproxMoney(12000, 'KRW', true)).toContain('12,000')
    expect(formatApproxMoney(12000, 'KRW', true).startsWith('≈ ')).toBe(true)
  })
})
