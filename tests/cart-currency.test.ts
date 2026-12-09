import { describe, expect, it } from 'vitest'
import {
  addManualItems,
  addScannedItems,
  cartTotals,
  defaultCart,
  displayCart,
  setDisplayCurrency,
  setRate,
  targetFromDisplay,
  updateCartItem,
  type CartState,
} from '../src/lib/cart'
import { BASE_CURRENCY, DEFAULT_KRW_PER_USD } from '../src/lib/currency'
import type { ScanItem } from '../src/lib/parse'

const milk: ScanItem = { name: '우유', qty: 1, unit: '900ml', listPrice: 15000, discountPercent: 20, price: 12000 }

function krwCart(rate = DEFAULT_KRW_PER_USD): CartState {
  return addManualItems(defaultCart('KRW', rate), [milk], () => 'milk')
}

describe('defaultCart', () => {
  it('stores the usual USD target in won', () => {
    const cart = defaultCart('USD')
    expect(cart.currency).toBe('USD')
    expect(cart.rate).toBe(DEFAULT_KRW_PER_USD)
    expect(cart.target).toBe(66000) // $50 at 1,320
    expect(cart.items).toEqual([])
    expect(displayCart(cart).target).toBe(50)
  })

  it('keeps a KRW target as typed', () => {
    expect(defaultCart('KRW').target).toBe(50000)
  })
})

describe('displaying the cart in another currency', () => {
  it('converts the won amounts instead of only swapping the symbol', () => {
    const cart = setDisplayCurrency(krwCart(), 'USD')
    const shown = displayCart(cart)

    expect(shown.currency).toBe('USD')
    expect(shown.items[0]).toMatchObject({ name: '우유', qty: 1, listPrice: 11.36, price: 9.09 })
    expect(shown.items[0]?.discountPercent).toBe(20)
    expect(cartTotals(shown.items, shown.currency).paid).toBe(9.09)
    expect(shown.converted).toBe(true)
    // The won amounts the shopper entered are still what is stored.
    expect(cart.items[0]).toMatchObject({ listPrice: 15000, price: 12000 })
  })

  it('converts the target too, so a $50 goal stays a $50 goal', () => {
    const cart = setDisplayCurrency(defaultCart('USD'), 'KRW')
    expect(displayCart(cart).target).toBe(66000)
    expect(displayCart(setDisplayCurrency(cart, 'USD')).target).toBe(50)
  })

  it('shows won exactly, without the approximate mark, in the base currency', () => {
    expect(displayCart(krwCart()).converted).toBe(false)
    expect(displayCart(krwCart()).items[0]?.price).toBe(12000)
  })

  it('does not drift or lose anything when the currency is toggled repeatedly', () => {
    const start = krwCart()
    let cart = start
    for (let i = 0; i < 5; i += 1) {
      cart = setDisplayCurrency(cart, 'USD')
      expect(cartTotals(displayCart(cart).items, 'USD').paid).toBe(9.09)
      cart = setDisplayCurrency(cart, 'KRW')
    }
    expect(cart).toEqual(start)
    expect(cartTotals(displayCart(cart).items, 'KRW').paid).toBe(12000)
  })

  it('marks a cart approximate when one line came from a foreign receipt', () => {
    const usdScan: ScanItem = { name: 'Milk', qty: 1, unit: '1 gal', listPrice: 4.49, discountPercent: 0, price: 4.49 }
    const cart = addScannedItems(defaultCart('KRW'), [usdScan], 'USD', () => 'us-milk')
    expect(cart.items[0]).toMatchObject({ price: 5927, approx: true })

    const shownInWon = displayCart(setDisplayCurrency(cart, 'KRW'))
    expect(shownInWon.converted).toBe(true)
    expect(shownInWon.items[0]?.price).toBe(5927)
  })
})

describe('adding scanned lines', () => {
  it('stores a USD receipt in won and shows the receipt currency', () => {
    const receipt: ScanItem[] = [
      { name: 'Sourdough Bread', qty: 2, unit: '24 oz', listPrice: 5.99, discountPercent: 20, price: 4.79 },
    ]
    const cart = addScannedItems(defaultCart('KRW'), receipt, 'USD', () => 'bread')

    expect(cart.currency).toBe('USD')
    expect(cart.items[0]).toMatchObject({
      id: 'bread',
      listPrice: 7907,
      price: 6323,
      discountPercent: 20,
      approx: true,
    })
    expect(displayCart(cart).items[0]).toMatchObject({ listPrice: 5.99, price: 4.79 })
    expect(cartTotals(displayCart(cart).items, 'USD').paid).toBe(9.58)
  })

  it('leaves an existing won line exactly as it was', () => {
    const cart = addScannedItems(krwCart(), [
      { name: '치즈', qty: 1, unit: null, listPrice: 5000, discountPercent: 0, price: 5000 },
    ], 'KRW', () => 'cheese')

    expect(cart.items.map((item) => item.price)).toEqual([12000, 5000])
    expect(cart.items.every((item) => item.approx === undefined)).toBe(true)
    expect(cartTotals(cart.items, BASE_CURRENCY).paid).toBe(17000)
  })

  it('does not mark a won receipt approximate', () => {
    const cart = addScannedItems(defaultCart('USD'), [
      { name: '우유', qty: 1, unit: '900ml', listPrice: 2980, discountPercent: 40, price: 1788 },
    ], 'KRW', () => 'kr-milk')

    expect(cart.currency).toBe('KRW')
    expect(cart.items[0]).toMatchObject({ price: 1788 })
    expect(cart.items[0]?.approx).toBeUndefined()
  })
})

describe('adding a line by hand', () => {
  it('stores a typed dollar price in won', () => {
    const cart = addManualItems(setDisplayCurrency(defaultCart('KRW'), 'USD'), [
      { name: 'Coffee', qty: 1, unit: null, listPrice: 3, discountPercent: 0, price: 3 },
    ], () => 'coffee')

    expect(cart.items[0]).toMatchObject({ price: 3960, listPrice: 3960, approx: true })
    expect(displayCart(cart).items[0]?.price).toBe(3)
  })
})

describe('editing a line while another currency is shown', () => {
  const usdCart = () =>
    addScannedItems(defaultCart('KRW'), [
      { name: 'Bread', qty: 1, unit: null, listPrice: 5.99, discountPercent: 20, price: 4.79 },
    ], 'USD', () => 'bread')

  it('applies a dollar edit to the shown values and stores it in won', () => {
    const cart = updateCartItem(usdCart(), 'bread', { price: 3 })
    expect(cart.items[0]).toMatchObject({ listPrice: 7907, price: 3960, approx: true })
    expect(cart.items[0]?.discountPercent).toBe(49.9)
    expect(displayCart(cart).items[0]?.price).toBe(3)
  })

  it('turns the stored amount exact again when the edit is made in won', () => {
    const inWon = setDisplayCurrency(usdCart(), 'KRW')
    const cart = updateCartItem(inWon, 'bread', { listPrice: 5000 })

    expect(cart.items[0]).toMatchObject({ listPrice: 5000, price: 4000, discountPercent: 20 })
    expect(cart.items[0]?.approx).toBe(false)
  })

  it('does not touch prices or the approximate flag for a quantity edit', () => {
    const before = usdCart()
    const cart = updateCartItem(before, 'bread', { qty: 3 })
    expect(cart.items[0]?.qty).toBe(3)
    expect(cart.items[0]?.price).toBe(before.items[0]?.price)
    expect(cart.items[0]?.approx).toBe(true)
  })

  it('returns the same state when nothing was edited', () => {
    const before = usdCart()
    expect(updateCartItem(before, 'bread', {})).toBe(before)
    expect(updateCartItem(before, 'missing', { qty: 2 })).not.toBe(before)
    expect(updateCartItem(before, 'missing', { qty: 2 }).items).toEqual(before.items)
  })
})

describe('target and rate edits', () => {
  it('stores a target typed in the display currency in won', () => {
    expect(targetFromDisplay(50, 'USD', 1320)).toBe(66000)
    expect(targetFromDisplay(50000, 'KRW', 1320)).toBe(50000)
  })

  it('replaces an unusable rate with the default one', () => {
    expect(setRate(defaultCart('USD'), 0).rate).toBe(DEFAULT_KRW_PER_USD)
    expect(setRate(defaultCart('USD'), 1450).rate).toBe(1450)
  })

  it('reconverts what is shown when the rate changes, without touching the won amounts', () => {
    const cart = setDisplayCurrency(krwCart(1450), 'USD')
    expect(displayCart(cart).items[0]?.price).toBe(8.28) // 12,000 / 1,450
    const cheaper = setRate(cart, 1200)
    expect(displayCart(cheaper).items[0]?.price).toBe(10)
    expect(cheaper.items[0]?.price).toBe(12000)
  })
})
