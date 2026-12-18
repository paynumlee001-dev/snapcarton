import { describe, expect, it } from 'vitest'
import {
  DEFAULT_TARGET,
  MANUAL_NAME_MAX,
  MAX_QTY,
  addItems,
  cartTotals,
  parseManualItem,
  previewManualPrice,
  removeItem,
  setQty,
  targetProgress,
  updateItemFields,
  type CartItem,
  type ManualItemDraft,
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

function manualDraft(overrides: Partial<ManualItemDraft> = {}): ManualItemDraft {
  return { name: '우유 1L', price: '2,980', pct: '', qty: '', ...overrides }
}

describe('parseManualItem', () => {
  it('builds a line from a name and a price alone', () => {
    const parsed = parseManualItem(manualDraft(), 'KRW')
    expect(parsed).toEqual({
      ok: true,
      item: { name: '우유 1L', qty: 1, unit: null, listPrice: 2980, discountPercent: 0, price: 2980 },
    })
  })

  it('applies the discount rate to the paid price', () => {
    const parsed = parseManualItem(manualDraft({ pct: '40' }), 'KRW')
    expect(parsed.ok && parsed.item).toMatchObject({ listPrice: 2980, discountPercent: 40, price: 1788 })
  })

  it('rounds USD to cents and discounts from the rounded regular price', () => {
    const parsed = parseManualItem(manualDraft({ name: 'Milk', price: '5.99', pct: '20' }), 'USD')
    expect(parsed.ok && parsed.item).toMatchObject({ listPrice: 5.99, discountPercent: 20, price: 4.79 })
  })

  it('reads a quantity and defaults it to one', () => {
    const withQty = parseManualItem(manualDraft({ qty: '3' }), 'KRW')
    expect(withQty.ok && withQty.item.qty).toBe(3)
    const empty = parseManualItem(manualDraft({ qty: '  ' }), 'KRW')
    expect(empty.ok && empty.item.qty).toBe(1)
  })

  it('rounds and clamps the quantity', () => {
    const rounded = parseManualItem(manualDraft({ qty: '2.6' }), 'KRW')
    expect(rounded.ok && rounded.item.qty).toBe(3)
    const capped = parseManualItem(manualDraft({ qty: '5000' }), 'KRW')
    expect(capped.ok && capped.item.qty).toBe(MAX_QTY)
  })

  it('reads full-width digits, commas and a percent sign', () => {
    const parsed = parseManualItem(manualDraft({ price: '２，９８０', pct: '20%' }), 'KRW')
    expect(parsed.ok && parsed.item).toMatchObject({ listPrice: 2980, discountPercent: 20, price: 2384 })
  })

  it('collapses spaces and truncates a long name', () => {
    const spaced = parseManualItem(manualDraft({ name: '  Bread   loaf ' }), 'KRW')
    expect(spaced.ok && spaced.item.name).toBe('Bread loaf')
    const long = parseManualItem(manualDraft({ name: '가'.repeat(150) }), 'KRW')
    expect(long.ok && long.item.name).toHaveLength(MANUAL_NAME_MAX)
  })

  it('accepts a full discount and no discount', () => {
    const full = parseManualItem(manualDraft({ pct: '100' }), 'KRW')
    expect(full.ok && full.item).toMatchObject({ discountPercent: 100, price: 0 })
    const none = parseManualItem(manualDraft({ pct: '0' }), 'KRW')
    expect(none.ok && none.item).toMatchObject({ discountPercent: 0, price: 2980 })
  })

  it('reports a missing name first', () => {
    expect(parseManualItem(manualDraft({ name: '   ', price: '' }), 'KRW')).toEqual({
      ok: false,
      error: 'name',
    })
    expect(parseManualItem(manualDraft({ name: '' }), 'KRW')).toEqual({ ok: false, error: 'name' })
  })

  it('reports a missing, zero, negative or unreadable price', () => {
    for (const price of ['', '0', '-100', 'abc', '2 for $6']) {
      expect(parseManualItem(manualDraft({ price }), 'KRW')).toEqual({ ok: false, error: 'price' })
    }
  })

  it('rejects a price that rounds to zero in the display currency', () => {
    expect(parseManualItem(manualDraft({ price: '0.001' }), 'USD')).toEqual({
      ok: false,
      error: 'price',
    })
  })

  it('reports a discount outside 0–100 or not a number', () => {
    for (const pct of ['101', '-5', 'abc']) {
      expect(parseManualItem(manualDraft({ pct }), 'KRW')).toEqual({ ok: false, error: 'percent' })
    }
  })

  it('reports a quantity below one or not a number', () => {
    for (const qty of ['0', '-2', 'abc', '0.4']) {
      expect(parseManualItem(manualDraft({ qty }), 'KRW')).toEqual({ ok: false, error: 'qty' })
    }
  })
})

describe('previewManualPrice', () => {
  it('shows the typed price when there is no discount', () => {
    expect(previewManualPrice('10,000', '', 'KRW')).toEqual({
      listPrice: 10000,
      discountPercent: 0,
      price: 10000,
    })
  })

  it('shows the discounted price per unit', () => {
    expect(previewManualPrice('10000', '25', 'KRW')).toEqual({
      listPrice: 10000,
      discountPercent: 25,
      price: 7500,
    })
    expect(previewManualPrice('5.99', '20%', 'USD')).toEqual({
      listPrice: 5.99,
      discountPercent: 20,
      price: 4.79,
    })
  })

  it('is null until the price and discount can be used', () => {
    expect(previewManualPrice('', '20', 'KRW')).toBeNull()
    expect(previewManualPrice('0', '', 'KRW')).toBeNull()
    expect(previewManualPrice('10000', '101', 'KRW')).toBeNull()
    expect(previewManualPrice('10000', 'abc', 'KRW')).toBeNull()
  })
})
