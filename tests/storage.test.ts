import { beforeEach, describe, expect, it } from 'vitest'
import { loadCart, saveCart } from '../src/lib/storage'
import { addScannedItems, defaultCart, setRate } from '../src/lib/cart'
import { DEFAULT_KRW_PER_USD } from '../src/lib/currency'

const V2_KEY = 'snapcarton.cart.v2'
const V1_KEY = 'snapcarton.cart.v1'

/** A localStorage stand-in: the app's cart is only ever read through `window`. */
function installStorage(initial: Record<string, string> = {}): Map<string, string> {
  const store = new Map(Object.entries(initial))
  const localStorage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value)
    },
    removeItem: (key: string) => {
      store.delete(key)
    },
    key: (index: number) => Array.from(store.keys())[index] ?? null,
    get length() {
      return store.size
    },
    clear: () => store.clear(),
  }
  ;(globalThis as { window?: unknown }).window = { localStorage }
  return store
}

const legacyUsd = {
  version: 1,
  currency: 'USD',
  target: 50,
  items: [
    { id: 'milk', name: '2% Milk', qty: 1, unit: '1 gal', listPrice: 4.49, discountPercent: 0, price: 4.49 },
    { id: 'bread', name: 'Sourdough Bread', qty: 2, unit: '24 oz', listPrice: 5.99, discountPercent: 20, price: 4.79 },
  ],
}

const legacyKrw = {
  version: 1,
  currency: 'KRW',
  target: 50000,
  items: [
    { id: '우유', name: '서울우유', qty: 1, unit: '900ml', listPrice: 2980, discountPercent: 40, price: 1788 },
  ],
}

beforeEach(() => {
  installStorage()
})

describe('a cart stored by the previous version', () => {
  it('is migrated to won so the same amounts stay on screen', () => {
    installStorage({ [V1_KEY]: JSON.stringify(legacyUsd) })
    const cart = loadCart()

    expect(cart).not.toBeNull()
    expect(cart?.currency).toBe('USD')
    expect(cart?.rate).toBe(DEFAULT_KRW_PER_USD)
    expect(cart?.target).toBe(66000) // $50 at 1,320
    expect(cart?.items.map((item) => [item.id, item.price, item.approx])).toEqual([
      ['milk', 5927, true],
      ['bread', 6323, true],
    ])
  })

  it('keeps a won cart exact', () => {
    installStorage({ [V1_KEY]: JSON.stringify(legacyKrw) })
    const cart = loadCart()

    expect(cart?.currency).toBe('KRW')
    expect(cart?.target).toBe(50000)
    expect(cart?.items[0]).toMatchObject({ name: '서울우유', price: 1788, listPrice: 2980 })
    expect(cart?.items[0]?.approx).toBeUndefined()
  })

  it('is not read again once the won cart has been saved', () => {
    const store = installStorage({ [V1_KEY]: JSON.stringify(legacyUsd) })
    const migrated = loadCart()
    saveCart(migrated!)

    expect(store.has(V2_KEY)).toBe(true)
    expect(JSON.parse(store.get(V2_KEY)!).version).toBe(2)
    expect(loadCart()).toEqual(migrated)
  })
})

describe('a cart stored by this version', () => {
  it('round-trips the display currency, the rate, the target and the items', () => {
    const cart = setRate(
      addScannedItems(defaultCart('KRW'), [
        { name: 'Bread', qty: 1, unit: null, listPrice: 5.99, discountPercent: 20, price: 4.79 },
      ], 'USD', () => 'bread'),
      1450,
    )
    saveCart(cart)
    const loaded = loadCart()

    expect(loaded).toEqual(cart)
    expect(loaded?.items[0]?.approx).toBe(true)
  })

  it('falls back to the default rate when the stored one is nonsense', () => {
    installStorage({
      [V2_KEY]: JSON.stringify({ version: 2, currency: 'KRW', rate: 0, target: 30000, items: [] }),
    })
    expect(loadCart()?.rate).toBe(DEFAULT_KRW_PER_USD)
  })

  it('uses the usual target for the currency when the stored target is missing', () => {
    installStorage({ [V2_KEY]: JSON.stringify({ version: 2, currency: 'USD', rate: 1320, items: [] }) })
    expect(loadCart()?.target).toBe(66000)
  })

  it('drops unreadable items instead of losing the whole cart', () => {
    installStorage({
      [V2_KEY]: JSON.stringify({
        version: 2,
        currency: 'KRW',
        rate: 1320,
        target: 10000,
        items: [null, 'nope', { name: '' }, { name: '김', qty: 1, listPrice: 1000, price: 900 }],
      }),
    })
    const cart = loadCart()
    expect(cart?.items).toHaveLength(1)
    expect(cart?.items[0]?.name).toBe('김')
  })
})

describe('reading a cart that is not there or is broken', () => {
  it('returns null with no stored cart', () => {
    expect(loadCart()).toBeNull()
  })

  it('looks past invalid JSON to the older key', () => {
    installStorage({ [V2_KEY]: '{not json', [V1_KEY]: JSON.stringify(legacyKrw) })
    expect(loadCart()?.currency).toBe('KRW')
  })

  it('returns null when both shapes are broken', () => {
    installStorage({ [V2_KEY]: 'null', [V1_KEY]: '[]' })
    expect(loadCart()).toBeNull()
  })
})
