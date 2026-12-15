import { describe, expect, it } from 'vitest'
import {
  CartImportError,
  MAX_IMPORT_ITEMS,
  importCartJson,
  type ImportedCart,
} from '../src/lib/import'
import { itemsToJson } from '../src/lib/export'
import { defaultCart, type CartState } from '../src/lib/cart'
import { DEFAULT_KRW_PER_USD, convertMoney } from '../src/lib/currency'
import {
  BACKUP_STORAGE_KEY,
  backupCartBeforeReplace,
  backupFileContents,
  readBackup,
} from '../src/lib/storage'
import type { CartItem } from '../src/lib/cart'

const RATE = 1320

/** A cart in the app's stored shape: won amounts, display currency, reference rate. */
function cartInWon(overrides: Partial<CartState> = {}): CartState {
  return {
    currency: 'KRW',
    rate: DEFAULT_KRW_PER_USD,
    target: 30000,
    items: [
      {
        id: 'a',
        name: '서울우유',
        qty: 1,
        unit: '900ml',
        listPrice: 2980,
        discountPercent: 40,
        price: 1788,
      },
      {
        id: 'b',
        name: 'Sourdough Bread',
        qty: 2,
        unit: null,
        listPrice: 6000,
        discountPercent: 0,
        price: 6000,
      },
    ],
    ...overrides,
  }
}

function importError(text: string, fallbackCurrency: 'KRW' | 'USD' = 'USD'): string {
  try {
    importCartJson(text, { fallbackCurrency })
  } catch (error) {
    return error instanceof CartImportError ? error.code : `unexpected: ${String(error)}`
  }
  return 'no error'
}

function ok(text: string, fallbackCurrency: 'KRW' | 'USD' = 'USD'): ImportedCart {
  return importCartJson(text, { fallbackCurrency })
}

/** A cart-state backup as the repair banner downloads it. */
function backupDoc(entries: Array<{ key: string; reason?: string; raw: string }>): string {
  const data = (raw: string) => {
    try {
      return JSON.parse(raw) as unknown
    } catch {
      return null
    }
  }
  return JSON.stringify({
    app: 'SnapCartOn',
    kind: 'cart-storage-backup',
    version: 1,
    savedAt: '2026-12-12T07:04:00.000Z',
    entries: entries.map((entry) => ({
      key: entry.key,
      reason: entry.reason ?? 'corrupt_json',
      raw: entry.raw,
      data: data(entry.raw),
    })),
  })
}

function v2Raw(overrides: Record<string, unknown> = {}): string {
  return JSON.stringify({ ...cartInWon(), version: 2, ...overrides })
}

function v1Raw(overrides: Record<string, unknown> = {}): string {
  return JSON.stringify({
    version: 1,
    currency: 'KRW',
    target: 50000,
    items: [
      { id: '우유', name: '서울우유', qty: 1, unit: '900ml', listPrice: 2980, discountPercent: 40, price: 1788 },
    ],
    ...overrides,
  })
}

/** A localStorage stand-in for the backup tests. */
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

describe('importCartJson — round trips', () => {
  it('restores a won cart exported with JSON exactly', () => {
    const cart = cartInWon()
    const doc = itemsToJson(cart.items, {
      source: 'cart',
      currency: 'KRW',
      target: cart.target,
      rate: cart.rate,
      converted: false,
      now: new Date('2026-12-15T09:00:00.000Z'),
    })
    const imported = ok(doc, 'KRW')
    expect(imported.from).toBe('export')
    expect(imported.currency).toBe('KRW')
    expect(imported.itemCount).toBe(2)
    expect(imported.droppedItems).toBe(0)
    expect(imported.cart.currency).toBe('KRW')
    expect(imported.cart.target).toBe(30000)
    expect(imported.cart.items.map((item) => [item.name, item.qty, item.unit, item.listPrice, item.price, item.discountPercent])).toEqual([
      ['서울우유', 1, '900ml', 2980, 1788, 40],
      ['Sourdough Bread', 2, null, 6000, 6000, 0],
    ])
    expect(imported.cart.items.every((item) => item.approx === undefined)).toBe(true)
  })

  it('turns a cart exported while shown in dollars back into the won it came from', () => {
    // The cart card shows won amounts in dollars at the reference rate.
    const shownUsd: CartItem[] = [
      { id: 'a', name: '서울우유', qty: 1, unit: '900ml', listPrice: 2.26, discountPercent: 40, price: 1.35 },
    ]
    const doc = itemsToJson(shownUsd, {
      source: 'cart',
      currency: 'USD',
      target: 22.73,
      rate: RATE,
      converted: true,
      now: new Date('2026-12-15T09:00:00.000Z'),
    })
    const imported = ok(doc)
    expect(imported.currency).toBe('USD')
    expect(imported.cart.currency).toBe('USD')
    expect(imported.cart.rate).toBe(RATE)
    // 1.35 × 1,320 ≈ 1,782 won, and the line is marked approximate.
    expect(imported.cart.items[0].price).toBe(Math.round(1.35 * RATE))
    expect(imported.cart.items[0].approx).toBe(true)
    // 22.73 × 1,320 ≈ 30,004 won — display rounding, not a different target.
    expect(Math.abs(imported.cart.target - 30000)).toBeLessThanOrEqual(5)
  })

  it('converts a dollar scan export at the default reference rate', () => {
    const doc = itemsToJson(
      [{ name: '2% Milk', qty: 1, unit: '1 gal', listPrice: 4.49, discountPercent: 0, price: 4.49 }],
      { source: 'scan', currency: 'USD', store: 'Trader Joe’s', date: '2026-12-14', now: new Date('2026-12-15T09:00:00.000Z') },
    )
    const imported = ok(doc)
    expect(imported.store).toBe('Trader Joe’s')
    expect(imported.date).toBe('2026-12-14')
    expect(imported.cart.rate).toBe(DEFAULT_KRW_PER_USD)
    expect(imported.cart.items[0].price).toBe(Math.round(4.49 * DEFAULT_KRW_PER_USD))
    expect(imported.cart.items[0].approx).toBe(true)
    // A scan export has no target, so the usual target for that currency is used.
    expect(imported.cart.target).toBe(convertMoney(50, 'USD', 'KRW', DEFAULT_KRW_PER_USD))
  })

  it('keeps every line of a cart that had duplicate rows', () => {
    const doc = JSON.stringify({
      version: 2,
      currency: 'KRW',
      rate: DEFAULT_KRW_PER_USD,
      target: 10000,
      items: [
        { id: '1', name: '우유', qty: 1, unit: null, listPrice: 1000, discountPercent: 0, price: 1000 },
        { id: '2', name: '우유', qty: 1, unit: null, listPrice: 1000, discountPercent: 0, price: 1000 },
      ],
    })
    const imported = ok(doc, 'KRW')
    expect(imported.itemCount).toBe(2)
    expect(new Set(imported.cart.items.map((item) => item.id)).size).toBe(2)
  })
})

describe('importCartJson — stored carts', () => {
  it('reads a v2 cart as won amounts and keeps its rate', () => {
    const raw = JSON.stringify({
      version: 2,
      currency: 'USD',
      rate: 1400,
      target: 29400,
      items: [{ id: 'a', name: '우유', qty: 1, unit: null, listPrice: 2940, discountPercent: 0, price: 2940 }],
    })
    const imported = ok(raw)
    expect(imported.from).toBe('stored')
    expect(imported.cart.currency).toBe('USD')
    expect(imported.cart.rate).toBe(1400)
    expect(imported.cart.items[0].price).toBe(2940)
    expect(imported.cart.target).toBe(29400)
  })

  it('converts a pre-v2 copy saved in won without marking it approximate', () => {
    const imported = ok(v1Raw(), 'KRW')
    expect(imported.cart.currency).toBe('KRW')
    expect(imported.cart.items[0].price).toBe(1788)
    expect(imported.cart.items[0].approx).toBeUndefined()
    expect(imported.cart.target).toBe(50000)
  })

  it('converts a pre-v2 copy saved in dollars and marks it approximate', () => {
    const imported = ok(
      v1Raw({
        currency: 'USD',
        target: 50,
        items: [{ id: 'x', name: 'Milk', qty: 1, unit: null, listPrice: 4.5, discountPercent: 0, price: 4.5 }],
      }),
    )
    expect(imported.cart.currency).toBe('USD')
    expect(imported.cart.items[0].price).toBe(Math.round(4.5 * DEFAULT_KRW_PER_USD))
    expect(imported.cart.items[0].approx).toBe(true)
    expect(imported.cart.target).toBe(Math.round(50 * DEFAULT_KRW_PER_USD))
  })

  it('treats a cart without a version but with a rate as won amounts', () => {
    const raw = JSON.stringify({
      currency: 'KRW',
      rate: 1320,
      items: [{ name: '우유', qty: 1, listPrice: 1000, price: 900 }],
    })
    const imported = ok(raw, 'KRW')
    expect(imported.cart.items[0].price).toBe(900)
    expect(imported.cart.items[0].approx).toBeUndefined()
  })

  it('reads amounts as the named currency when there is no version and no rate', () => {
    const raw = JSON.stringify({
      currency: 'USD',
      items: [{ name: 'Milk', qty: 1, listPrice: 5, price: 4 }],
    })
    const imported = ok(raw)
    expect(imported.cart.items[0].price).toBe(Math.round(4 * DEFAULT_KRW_PER_USD))
    expect(imported.cart.items[0].approx).toBe(true)
  })
})

describe('importCartJson — backup files', () => {
  it('restores the v2 copy from a backup download', () => {
    const imported = ok(backupDoc([{ key: 'snapcarton.cart.v2', raw: v2Raw() }]), 'KRW')
    expect(imported.from).toBe('backup')
    expect(imported.backupKey).toBe('snapcarton.cart.v2')
    expect(imported.itemCount).toBe(2)
    expect(imported.cart.items[0].price).toBe(1788)
  })

  it('prefers the readable v2 copy over the older one, whatever the file order', () => {
    const doc = backupDoc([
      { key: 'snapcarton.cart.v1', raw: v1Raw() },
      { key: 'snapcarton.cart.v2', raw: v2Raw() },
    ])
    const imported = ok(doc, 'KRW')
    expect(imported.backupKey).toBe('snapcarton.cart.v2')
    expect(imported.itemCount).toBe(2)
  })

  it('falls back to the older copy when the v2 text is corrupt', () => {    const doc = backupDoc([
      { key: 'snapcarton.cart.v2', raw: '{"version":2,"items":' },
      { key: 'snapcarton.cart.v1', raw: v1Raw() },
    ])
    const imported = ok(doc, 'KRW')
    expect(imported.backupKey).toBe('snapcarton.cart.v1')
    expect(imported.cart.items[0].name).toBe('서울우유')
  })

  it('restores the newest entry when the list holds several carts', () => {
    const older = v2Raw({ target: 10000 })
    const newer = v2Raw({ target: 40000 })
    const imported = ok(backupDoc([{ key: 'snapcarton.cart.v2', raw: older }, { key: 'snapcarton.cart.v2', raw: newer }]), 'KRW')
    expect(imported.cart.target).toBe(40000)
  })

  it('reads an entry that kept only the raw text in the download', () => {
    const doc = JSON.stringify({
      kind: 'cart-storage-backup',
      version: 1,
      entries: [{ key: 'snapcarton.cart.v2', raw: v2Raw() }],
    })
    const imported = ok(doc, 'KRW')
    expect(imported.itemCount).toBe(2)
  })

  it('skips an empty entry and restores the next one', () => {
    const doc = backupDoc([
      { key: 'snapcarton.cart.v2', raw: JSON.stringify({ version: 2, currency: 'KRW', items: [] }) },
      { key: 'snapcarton.cart.v1', raw: v1Raw() },
    ])
    const imported = ok(doc, 'KRW')
    expect(imported.backupKey).toBe('snapcarton.cart.v1')
    expect(imported.itemCount).toBe(1)
  })

  it('reports a backup whose text is all unreadable', () => {
    const doc = backupDoc([
      { key: 'snapcarton.cart.v2', raw: 'not json at all' },
      { key: 'snapcarton.cart.v1', raw: '{"version":1,"items":[' },
    ])
    expect(importError(doc)).toBe('backup_unreadable')
  })

  it('reports a backup from a newer build when nothing older can be read', () => {
    const newer = JSON.stringify({ version: 3, currency: 'KRW', items: [] })
    expect(importError(backupDoc([{ key: 'snapcarton.cart.v2', raw: newer }]))).toBe('newer_version')
  })

  it('restores the file made by the backup the cart card writes before a restore', () => {
    installStorage()
    const before = cartInWon()
    const record = backupCartBeforeReplace(before, new Date('2026-12-15T09:00:00.000Z'))
    expect(record).not.toBeNull()
    const stored = readBackup()
    expect(stored?.entries[0].key).toBe('snapcarton.cart.v2')
    expect(stored?.entries[0].reason).toBe('replaced_by_import')

    const imported = ok(backupFileContents(stored!), 'KRW')
    expect(imported.itemCount).toBe(2)
    expect(imported.cart.items.map((item) => item.price)).toEqual([1788, 6000])
    expect(imported.cart.target).toBe(30000)
  })
})

describe('importCartJson — rejections', () => {
  it('rejects an empty file', () => {
    expect(importError('')).toBe('empty')
    expect(importError('   \n\t ')).toBe('empty')
    expect(importError('\uFEFF')).toBe('empty')
  })

  it('rejects text that is not JSON', () => {
    expect(importError('snapcarton cart, honest')).toBe('bad_json')
    expect(importError('{version: 2}')).toBe('bad_json')
  })

  it('rejects JSON that is not a cart', () => {
    expect(importError('42')).toBe('not_a_cart')
    expect(importError('"snapcarton"')).toBe('not_a_cart')
    expect(importError('null')).toBe('not_a_cart')
    expect(importError('{"hello":"world"}')).toBe('not_a_cart')
  })

  it('rejects a cart with no lines in it', () => {
    expect(importError('[]')).toBe('no_items')
    expect(importError(JSON.stringify({ version: 2, currency: 'KRW', items: [] }))).toBe('no_items')
    expect(importError(itemsToJson([], { source: 'cart', currency: 'KRW', target: 50000 }))).toBe(
      'no_items',
    )
  })

  it('rejects a file from a newer export schema', () => {
    const doc = JSON.stringify({ app: 'SnapCartOn', schemaVersion: 3, currency: 'KRW', items: [] })
    expect(importError(doc)).toBe('newer_version')
  })

  it('rejects a stored cart from a newer build', () => {
    const doc = JSON.stringify({ version: 3, currency: 'KRW', items: [{ name: '우유', price: 100 }] })
    expect(importError(doc, 'KRW')).toBe('newer_version')
  })

  it('rejects lines that cannot become one cart line', () => {
    const doc = JSON.stringify({
      version: 2,
      currency: 'KRW',
      items: [{ name: '', listPrice: 1000, price: 900 }, { listPrice: 1000 }],
    })
    expect(importError(doc, 'KRW')).toBe('no_items')
  })
})

describe('importCartJson — messy files', () => {
  it('skips unreadable lines and counts them, repairing a line whose price cannot be used', () => {
    // A negative or non-numeric price is dropped by the shared item normalizer
    // and the line falls back to its regular price (the same repair a scan gets),
    // so no negative or NaN amount can reach the cart.
    const doc = JSON.stringify({
      version: 2,
      currency: 'KRW',
      items: [
        { id: '1', name: '우유', qty: 1, listPrice: 2980, discountPercent: 40, price: 1788 },
        { name: '' },
        'a string',
        null,
        { name: '음수', listPrice: 1000, price: -100 },
        { name: 'NaN', listPrice: 'abc', price: 100 },
        { id: '2', name: '식빵', qty: 1, listPrice: 3000, discountPercent: 0, price: 3000 },
      ],
    })
    const imported = ok(doc, 'KRW')
    expect(imported.itemCount).toBe(4)
    expect(imported.droppedItems).toBe(3)
    expect(imported.cart.items.map((item) => [item.name, item.price])).toEqual([
      ['우유', 1788],
      ['음수', 1000],
      ['NaN', 100],
      ['식빵', 3000],
    ])
  })

  it('clamps quantities to what the cart can hold', () => {
    const doc = JSON.stringify({
      version: 2,
      currency: 'KRW',
      items: [
        { name: 'zero', qty: 0, listPrice: 1000, price: 1000 },
        { name: 'huge', qty: 5000, listPrice: 1000, price: 1000 },
        { name: 'fraction', qty: 2.6, listPrice: 1000, price: 1000 },
      ],
    })
    const imported = ok(doc, 'KRW')
    expect(imported.cart.items.map((item) => item.qty)).toEqual([1, 999, 3])
  })

  it('never keeps a paid price above the regular price', () => {
    const doc = JSON.stringify({
      version: 2,
      currency: 'KRW',
      items: [{ name: '뒤집힘', qty: 1, listPrice: 1000, discountPercent: 0, price: 5000 }],
    })
    const item = ok(doc, 'KRW').cart.items[0]
    expect(item.price).toBe(1000)
    expect(item.discountPercent).toBe(0)
  })

  it('reads numbers written as text, thousands separators included', () => {
    const doc = JSON.stringify({
      version: 2,
      currency: 'KRW',
      items: [{ name: '우유', qty: '1', listPrice: '2,980', price: '1,788' }],
    })
    const item = ok(doc, 'KRW').cart.items[0]
    expect(item.listPrice).toBe(2980)
    expect(item.price).toBe(1788)
    expect(item.discountPercent).toBe(40)
  })

  it('keeps a usable target and falls back for a broken one', () => {
    const base = { version: 2, currency: 'KRW', items: [{ name: '우유', price: 1000 }] }
    expect(ok(JSON.stringify({ ...base, target: '1,500' }), 'KRW').cart.target).toBe(1500)
    expect(ok(JSON.stringify({ ...base, target: -500 }), 'KRW').cart.target).toBe(50000)
    expect(ok(JSON.stringify({ ...base, target: 'abc' }), 'KRW').cart.target).toBe(50000)
    expect(ok(JSON.stringify({ ...base }), 'KRW').cart.target).toBe(50000)
  })

  it('stops at the cart ceiling and counts the rest as skipped', () => {
    const items = Array.from({ length: MAX_IMPORT_ITEMS + 5 }, (_, index) => ({
      name: `품목 ${index}`,
      qty: 1,
      listPrice: 1000,
      price: 1000,
    }))
    const imported = ok(JSON.stringify({ version: 2, currency: 'KRW', items }), 'KRW')
    expect(imported.itemCount).toBe(MAX_IMPORT_ITEMS)
    expect(imported.droppedItems).toBe(5)
  })

  it('reads a bare item list as won amounts', () => {
    const doc = JSON.stringify([
      { name: '우유', qty: 1, listPrice: 2980, price: 1788 },
      { name: '식빵', qty: 2, listPrice: 3000, price: 3000 },
    ])
    const imported = ok(doc, 'USD')
    expect(imported.from).toBe('items')
    expect(imported.itemCount).toBe(2)
    // The amounts are won, not dollars; only the display currency is taken from the cart.
    expect(imported.cart.items[0].price).toBe(1788)
    expect(imported.cart.currency).toBe('USD')
    expect(imported.cart.items[0].approx).toBeUndefined()
  })

  it('ignores a leading BOM and surrounding whitespace', () => {
    const imported = ok(`\uFEFF\n  ${v2Raw()}  \n`, 'KRW')
    expect(imported.itemCount).toBe(2)
  })

  it('keeps the store, date and export time an export carried', () => {
    const doc = JSON.stringify({
      app: 'SnapCartOn',
      schemaVersion: 2,
      exportedAt: '2026-12-10T07:10:00.000Z',
      source: 'cart',
      currency: 'KRW',
      store: '이마트',
      date: '2026-12-09',
      target: 20000,
      conversion: null,
      items: [{ name: '우유', qty: 1, listPrice: 2000, price: 2000 }],
    })
    const imported = ok(doc, 'KRW')
    expect(imported.store).toBe('이마트')
    expect(imported.date).toBe('2026-12-09')
    expect(imported.exportedAt).toBe('2026-12-10T07:10:00.000Z')
  })
})

describe('backupCartBeforeReplace', () => {
  it('adds the cart to the backup list under the cart key', () => {
    const store = installStorage()
    const record = backupCartBeforeReplace(defaultCart('KRW'), new Date('2026-12-15T09:00:00.000Z'))
    expect(record?.entries).toHaveLength(1)
    expect(record?.entries[0].reason).toBe('replaced_by_import')
    const saved = JSON.parse(store.get(BACKUP_STORAGE_KEY) ?? '{}') as { entries: { raw: string }[] }
    expect(JSON.parse(saved.entries[0].raw)).toMatchObject({ version: 2, currency: 'KRW' })
  })

  it('does not store the same cart twice', () => {
    installStorage()
    const cart = cartInWon()
    backupCartBeforeReplace(cart, new Date('2026-12-15T09:00:00.000Z'))
    const again = backupCartBeforeReplace(cart, new Date('2026-12-15T10:00:00.000Z'))
    expect(again?.entries).toHaveLength(1)
    // The original time is kept, so the notice does not look freshly updated.
    expect(again?.savedAt).toBe('2026-12-15T09:00:00.000Z')
  })

  it('keeps the previous backup alongside a new one', () => {
    installStorage()
    backupCartBeforeReplace(cartInWon(), new Date('2026-12-15T09:00:00.000Z'))
    const changed = cartInWon({ target: 40000 })
    const record = backupCartBeforeReplace(changed, new Date('2026-12-15T10:00:00.000Z'))
    expect(record?.entries).toHaveLength(2)
    expect(record?.savedAt).toBe('2026-12-15T10:00:00.000Z')
  })
})
