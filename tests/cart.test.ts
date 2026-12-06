import { describe, expect, it } from 'vitest'
import {
  DEFAULT_TARGET,
  addItems,
  cartTotals,
  removeItem,
  setQty,
  targetProgress,
  updateItemFields,
  type CartItem,
} from '../src/lib/cart'
import { formatMoney, formatMoneyShort, formatPercent, moneyInputValue } from '../src/lib/format'
import type { ScanItem } from '../src/lib/parse'

function makeItem(overrides: Partial<CartItem> = {}): CartItem {
  return {
    id: overrides.id ?? 'id-1',
    name: 'Milk',
    qty: 1,
    unit: null,
    listPrice: 4.49,
    discountPercent: 0,
    price: 4.49,
    ...overrides,
  }
}

function scan(overrides: Partial<ScanItem> = {}): ScanItem {
  return { name: 'Bread', qty: 1, unit: '24 oz', listPrice: 5.99, discountPercent: 20, price: 4.79, ...overrides }
}

describe('addItems', () => {
  it('adds new rows with generated ids', () => {
    const result = addItems([], [scan()], () => 'a')
    expect(result).toHaveLength(1)
    expect(result[0]?.id).toBe('a')
  })

  it('folds an identical row into the existing one', () => {
    const cart = addItems([], [scan()], () => 'a')
    const merged = addItems(cart, [scan()], () => 'b')
    expect(merged).toHaveLength(1)
    expect(merged[0]?.qty).toBe(2)
    expect(merged[0]?.id).toBe('a')
  })

  it('keeps rows apart when the price differs', () => {
    const cart = addItems([], [scan()], () => 'a')
    const merged = addItems(cart, [scan({ price: 3.99 })], () => 'b')
    expect(merged).toHaveLength(2)
  })

  it('matches names case-insensitively and trims them for comparison', () => {
    const cart = addItems([], [scan({ name: 'Milk' })], () => 'a')
    expect(addItems(cart, [scan({ name: '  milk ' })], () => 'b')).toHaveLength(1)
  })

  it('keeps the incoming quantity when different', () => {
    const cart = addItems([], [scan({ qty: 3 })], () => 'a')
    expect(cart[0]?.qty).toBe(3)
    expect(addItems(cart, [scan({ qty: 2 })], () => 'b')[0]?.qty).toBe(5)
  })

  it('ignores rows without a name', () => {
    expect(addItems([], [scan({ name: '   ' })])).toHaveLength(0)
  })

  it('does not mutate the input array', () => {
    const cart = [makeItem()]
    const next = addItems(cart, [scan()], () => 'b')
    expect(cart).toHaveLength(1)
    expect(next).toHaveLength(2)
  })
})

describe('quantity and removal', () => {
  it('updates a quantity', () => {
    expect(setQty([makeItem()], 'id-1', 4)[0]?.qty).toBe(4)
  })

  it('removes the row when the quantity drops below one', () => {
    expect(setQty([makeItem()], 'id-1', 0)).toHaveLength(0)
  })

  it('removes by id', () => {
    const items = [makeItem({ id: 'a' }), makeItem({ id: 'b' })]
    expect(removeItem(items, 'a').map((item) => item.id)).toEqual(['b'])
  })
})

describe('cartTotals', () => {
  it('sums paid and regular prices with quantities', () => {
    const items = [
      makeItem({ id: 'a', price: 4.79, listPrice: 5.99, qty: 2 }),
      makeItem({ id: 'b', price: 1.99, listPrice: 1.99, qty: 1 }),
    ]
    const totals = cartTotals(items, 'USD')
    expect(totals.paid).toBe(11.57)
    expect(totals.list).toBe(13.97)
    expect(totals.savings).toBe(2.4)
    expect(totals.units).toBe(3)
    expect(totals.rows).toBe(2)
    expect(totals.savingsPercent).toBe(17.2)
  })

  it('is all zeros for an empty cart', () => {
    expect(cartTotals([], 'KRW')).toEqual({
      rows: 0,
      units: 0,
      paid: 0,
      list: 0,
      savings: 0,
      savingsPercent: 0,
    })
  })

  it('rounds KRW totals to whole won', () => {
    const items = [makeItem({ id: 'a', price: 1788.4, listPrice: 2980, qty: 3 })]
    expect(cartTotals(items, 'KRW').paid).toBe(5365)
  })
})

describe('targetProgress', () => {
  it('reports what is still missing', () => {
    const progress = targetProgress(41.74, 50)
    expect(progress.percent).toBe(83.5)
    expect(progress.remaining).toBe(8.26)
    expect(progress.over).toBe(0)
    expect(progress.reached).toBe(false)
    expect(progress.active).toBe(true)
  })

  it('marks a reached target and reports the overshoot', () => {
    const progress = targetProgress(53.2, 50)
    expect(progress.percent).toBe(100)
    expect(progress.reached).toBe(true)
    expect(progress.over).toBe(3.2)
    expect(progress.remaining).toBe(0)
  })

  it('is inactive without a target', () => {
    expect(targetProgress(12, 0)).toMatchObject({ active: false, percent: 0, reached: false })
    expect(targetProgress(12, Number.NaN).active).toBe(false)
  })

  it('is exactly complete at the target', () => {
    const progress = targetProgress(50000, 50000)
    expect(progress.reached).toBe(true)
    expect(progress.percent).toBe(100)
    expect(progress.over).toBe(0)
  })
})

describe('updateItemFields', () => {
  const item = makeItem({ id: 'a', price: 4.79, listPrice: 5.99, discountPercent: 20, qty: 1 })

  it('recomputes the paid price when the rate changes', () => {
    const next = updateItemFields(item, { discountPercent: 40 }, 'USD')
    expect(next.discountPercent).toBe(40)
    expect(next.price).toBe(3.59)
  })

  it('recomputes the paid price when the regular price changes', () => {
    const next = updateItemFields(item, { listPrice: 10 }, 'USD')
    expect(next.price).toBe(8)
  })

  it('recomputes the rate when the paid price changes', () => {
    const next = updateItemFields(item, { price: 3 }, 'USD')
    expect(next.price).toBe(3)
    expect(next.discountPercent).toBe(49.9)
  })

  it('leaves the paid price alone for a name-only edit', () => {
    const next = updateItemFields(item, { name: 'Sourdough loaf' }, 'USD')
    expect(next.price).toBe(4.79)
    expect(next.discountPercent).toBe(20)
  })

  it('never lets the paid price pass the regular price', () => {
    const next = updateItemFields(item, { price: 99 }, 'USD')
    expect(next.price).toBe(5.99)
    expect(next.discountPercent).toBe(0)
  })

  it('keeps a name edit from emptying the field', () => {
    expect(updateItemFields(item, { name: '   ' }, 'USD').name).toBe('Milk')
  })
})

describe('format helpers', () => {
  it('formats KRW and USD', () => {
    expect(formatMoney(2980, 'KRW')).toContain('2,980')
    expect(formatMoney(4.99, 'USD')).toBe('$4.99')
    expect(formatMoneyShort(50, 'USD')).toBe('$50')
    expect(formatMoneyShort(50000, 'KRW')).toContain('50,000')
    expect(formatPercent(83.5, 1)).toBe('83.5%')
    expect(moneyInputValue(4.5, 'USD')).toBe('4.50')
    expect(moneyInputValue(2980, 'KRW')).toBe('2980')
  })
})

describe('defaults', () => {
  it('offers a sane target per currency', () => {
    expect(DEFAULT_TARGET.USD).toBe(50)
    expect(DEFAULT_TARGET.KRW).toBe(50000)
  })
})
