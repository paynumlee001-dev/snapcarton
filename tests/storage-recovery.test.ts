import { beforeEach, describe, expect, it } from 'vitest'
import {
  BACKUP_STORAGE_KEY,
  backupFileContents,
  backupFileName,
  clearBackup,
  loadCart,
  loadCartReport,
  readBackup,
  saveCart,
} from '../src/lib/storage'
import { addScannedItems, defaultCart } from '../src/lib/cart'
import { DEFAULT_KRW_PER_USD } from '../src/lib/currency'

const V2_KEY = 'snapcarton.cart.v2'
const V1_KEY = 'snapcarton.cart.v1'
const NOW = new Date('2026-12-12T07:04:00.000Z')
const LATER = new Date('2026-12-13T09:30:00.000Z')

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

const legacyKrw = {
  version: 1,
  currency: 'KRW',
  target: 50000,
  items: [{ id: '우유', name: '서울우유', qty: 1, unit: '900ml', listPrice: 2980, discountPercent: 40, price: 1788 }],
}

function v2WithItems(names: string[], extra: Record<string, unknown> = {}) {
  return {
    version: 2,
    currency: 'KRW',
    rate: DEFAULT_KRW_PER_USD,
    target: 30000,
    items: names.map((name, index) => ({
      id: `id-${index}`,
      name,
      qty: 1,
      unit: null,
      listPrice: 1000,
      discountPercent: 0,
      price: 1000,
    })),
    ...extra,
  }
}

beforeEach(() => {
  installStorage()
})

describe('a healthy stored cart leaves no notice and no backup', () => {
  it('reads a current cart silently', () => {
    const store = installStorage({ [V2_KEY]: JSON.stringify(v2WithItems(['김', '우유'])) })
    const load = loadCartReport(NOW)

    expect(load.cart?.items.map((item) => item.name)).toEqual(['김', '우유'])
    expect(load.issue).toBeNull()
    expect(load.backup).toBeNull()
    expect(store.has(BACKUP_STORAGE_KEY)).toBe(false)
  })

  it('treats a v1 migration as a normal upgrade, not a repair', () => {
    const store = installStorage({ [V1_KEY]: JSON.stringify(legacyKrw) })
    const load = loadCartReport(NOW)

    expect(load.cart?.currency).toBe('KRW')
    expect(load.cart?.target).toBe(50000)
    expect(load.issue).toBeNull()
    expect(load.backup).toBeNull()
    expect(store.has(BACKUP_STORAGE_KEY)).toBe(false)
  })

  it('does not call an empty string a broken cart', () => {
    // Some extensions leave the key behind with nothing in it.
    installStorage({ [V2_KEY]: '   ' })
    const load = loadCartReport(NOW)

    expect(load.cart).toBeNull()
    expect(load.issue).toBeNull()
  })
})

describe('text that is not JSON', () => {
  it('reports it, keeps the raw text and starts empty', () => {
    const raw = '{not json at all'
    const store = installStorage({ [V2_KEY]: raw })
    const load = loadCartReport(NOW)

    expect(load.cart).toBeNull()
    expect(load.issue).toMatchObject({
      code: 'corrupt_json',
      key: V2_KEY,
      legacy: false,
      recovered: false,
      savedAt: NOW.toISOString(),
    })
    expect(load.backup?.entries).toEqual([{ key: V2_KEY, reason: 'corrupt_json', raw }])
    expect(JSON.parse(store.get(BACKUP_STORAGE_KEY)!).entries[0].raw).toBe(raw)
  })

  it('recovers the older cart and still backs the broken one up', () => {
    installStorage({ [V2_KEY]: '{"version":2,', [V1_KEY]: JSON.stringify(legacyKrw) })
    const load = loadCartReport(NOW)

    expect(load.cart?.items[0]?.name).toBe('서울우유')
    expect(load.issue?.code).toBe('corrupt_json')
    expect(load.issue?.recovered).toBe(true)
    expect(load.issue?.viaLegacy).toBe(true)
    expect(load.backup?.entries[0]?.key).toBe(V2_KEY)
  })

  it('reports a broken v1 cart when there is no v2 cart', () => {
    installStorage({ [V1_KEY]: 'nonsense' })
    const load = loadCartReport(NOW)

    expect(load.cart).toBeNull()
    expect(load.issue).toMatchObject({ code: 'corrupt_json', key: V1_KEY, legacy: true })
  })

  it('keeps the original text even after the app saves the repaired cart', () => {
    const raw = '{"version":2,"items":[{"name":'
    const store = installStorage({ [V2_KEY]: raw })
    const load = loadCartReport(NOW)
    saveCart(load.cart ?? defaultCart('USD'))

    expect(JSON.parse(store.get(V2_KEY)!).version).toBe(2)
    expect(readBackup()?.entries[0]?.raw).toBe(raw)
  })
})

describe('JSON in a shape this app does not store', () => {
  it.each([
    ['a list', '[]'],
    ['null', 'null'],
    ['a string', '"snapcarton"'],
    ['a number', '42'],
  ])('reports %s as an unexpected shape', (_label, raw) => {
    installStorage({ [V2_KEY]: raw })
    const load = loadCartReport(NOW)

    expect(load.cart).toBeNull()
    expect(load.issue?.code).toBe('unexpected_shape')
    expect(load.backup?.entries[0]?.raw).toBe(raw)
  })

  it('keeps the cart but reports an items field that is not a list', () => {
    installStorage({
      [V2_KEY]: JSON.stringify({ version: 2, currency: 'KRW', rate: 1320, target: 30000, items: { name: '김' } }),
    })
    const load = loadCartReport(NOW)

    expect(load.cart?.items).toEqual([])
    expect(load.issue).toMatchObject({ code: 'unexpected_shape', recovered: true, key: V2_KEY })
  })

  it('refuses a cart written by a newer version and backs it up', () => {
    const raw = JSON.stringify({ version: 3, currency: 'KRW', items: [] })
    installStorage({ [V2_KEY]: raw })
    const load = loadCartReport(NOW)

    expect(load.cart).toBeNull()
    expect(load.issue).toMatchObject({ code: 'newer_schema', recovered: false })
    expect(load.backup?.entries[0]?.raw).toBe(raw)
  })
})

describe('a cart that was only partly readable', () => {
  it('keeps the readable lines and counts the skipped ones', () => {
    const raw = JSON.stringify({
      version: 2,
      currency: 'KRW',
      rate: 1320,
      target: 50000,
      items: [null, 'nope', { name: '' }, { name: '김', qty: 1, listPrice: 1000, price: 900 }],
    })
    installStorage({ [V2_KEY]: raw })
    const load = loadCartReport(NOW)

    expect(load.cart?.items).toHaveLength(1)
    expect(load.cart?.items[0]?.name).toBe('김')
    expect(load.issue).toMatchObject({
      code: 'partial_items',
      recovered: true,
      viaLegacy: false,
      droppedItems: 3,
      totalItems: 4,
    })
    expect(load.backup?.entries[0]?.raw).toBe(raw)
  })

  it('reports lines past the 200-line ceiling, which the next save would drop', () => {
    const names = Array.from({ length: 203 }, (_, index) => `품목 ${index}`)
    installStorage({ [V2_KEY]: JSON.stringify(v2WithItems(names)) })
    const load = loadCartReport(NOW)

    expect(load.cart?.items).toHaveLength(200)
    expect(load.issue).toMatchObject({ code: 'partial_items', droppedItems: 3, totalItems: 203 })
  })

  it('reports a partly readable v1 cart as a legacy partial', () => {
    installStorage({
      [V1_KEY]: JSON.stringify({
        version: 1,
        currency: 'KRW',
        target: 50000,
        items: [legacyKrw.items[0], { name: '깨진 줄' }],
      }),
    })
    const load = loadCartReport(NOW)

    expect(load.cart?.items).toHaveLength(1)
    expect(load.issue).toMatchObject({ code: 'partial_items', legacy: true, droppedItems: 1 })
    expect(load.issue?.viaLegacy).toBe(false)
  })

  it('reads a v2 cart even when the older key is also broken', () => {
    installStorage({ [V2_KEY]: JSON.stringify(v2WithItems(['김'])), [V1_KEY]: '{oops' })
    const load = loadCartReport(NOW)

    expect(load.issue).toBeNull()
    expect(load.backup).toBeNull()
    expect(load.cart?.items).toHaveLength(1)
  })
})

describe('the backup itself', () => {
  it('is not rewritten when the same text is met again', () => {
    installStorage({ [V2_KEY]: '{"broken":' })
    const first = loadCartReport(NOW)
    const second = loadCartReport(LATER)

    expect(first.backup?.savedAt).toBe(NOW.toISOString())
    expect(second.backup?.savedAt).toBe(NOW.toISOString())
    expect(second.backup?.entries).toHaveLength(1)
  })

  it('adds a newer, different record without losing the older one', () => {
    const store = installStorage({ [V2_KEY]: '{"first":' })
    loadCartReport(NOW)
    store.set(V2_KEY, '{"second":')
    const second = loadCartReport(LATER)

    expect(second.backup?.savedAt).toBe(LATER.toISOString())
    expect(second.backup?.entries.map((entry) => entry.raw)).toEqual(['{"first":', '{"second":'])
  })

  it('survives a damaged backup record instead of crashing', () => {
    installStorage({ [BACKUP_STORAGE_KEY]: '{not a backup' })
    expect(readBackup()).toBeNull()
    expect(loadCartReport(NOW).backup).toBeNull()
  })

  it('is emptied on request, leaving the storage key gone', () => {
    const store = installStorage({ [V2_KEY]: '{"broken":' })
    loadCartReport(NOW)
    expect(store.has(BACKUP_STORAGE_KEY)).toBe(true)

    clearBackup()

    expect(store.has(BACKUP_STORAGE_KEY)).toBe(false)
    expect(readBackup()).toBeNull()
  })

  it('comes back on the next load while the unreadable text is still there', () => {
    // Clearing the backup cannot make the original safe: it is still in the cart key.
    installStorage({ [V2_KEY]: '{"broken":' })
    loadCartReport(NOW)
    clearBackup()

    const again = loadCartReport(LATER)
    expect(again.issue?.code).toBe('corrupt_json')
    expect(again.backup?.entries[0]?.raw).toBe('{"broken":')
    expect(again.backup?.savedAt).toBe(LATER.toISOString())
  })

  it('still reports the problem when storage refuses every write', () => {
    installStorage({ [V2_KEY]: '{"broken":' })
    const window = (
      globalThis as unknown as {
        window: { localStorage: { setItem: (key: string, value: string) => void } }
      }
    ).window
    window.localStorage.setItem = () => {
      throw new Error('QuotaExceededError')
    }
    const load = loadCartReport(NOW)

    expect(load.issue).toMatchObject({ code: 'corrupt_json', recovered: false, savedAt: null })
    expect(load.backup).toBeNull()
  })
})

describe('the downloaded backup file', () => {
  it('names itself with the date it was written', () => {
    expect(backupFileName(new Date(2026, 11, 12, 16, 4))).toBe('snapcarton-cart-backup-20261212-1604.json')
  })

  it('carries the raw text and the parsed value', () => {
    const raw = '{"version":2,"currency":"KRW","items":"nope"}'
    installStorage({ [V2_KEY]: raw })
    const record = loadCartReport(NOW).backup!
    const file = JSON.parse(backupFileContents(record))

    expect(file).toMatchObject({ app: 'SnapCartOn', kind: 'cart-storage-backup', savedAt: NOW.toISOString() })
    expect(file.entries[0].raw).toBe(raw)
    expect(file.entries[0].data).toEqual({ version: 2, currency: 'KRW', items: 'nope' })
  })

  it('keeps text that is not JSON as raw only', () => {
    installStorage({ [V2_KEY]: 'not json' })
    const file = JSON.parse(backupFileContents(loadCartReport(NOW).backup!))

    expect(file.entries[0].raw).toBe('not json')
    expect(file.entries[0].data).toBeNull()
  })
})

describe('storage that throws', () => {
  it('does not break the load', () => {
    installStorage()
    const window = (
      globalThis as unknown as {
        window: { localStorage: { getItem: (key: string) => string | null } }
      }
    ).window
    window.localStorage.getItem = () => {
      throw new Error('SecurityError')
    }

    expect(() => loadCartReport(NOW)).not.toThrow()
    expect(loadCart()).toBeNull()
  })
})

describe('the cart a repaired load hands back', () => {
  it('keeps approximate marks and the saved display currency', () => {
    const cart = addScannedItems(defaultCart('KRW'), [
      { name: 'Bread', qty: 1, unit: null, listPrice: 5.99, discountPercent: 0, price: 5.99 },
    ], 'USD')
    saveCart(cart)
    const load = loadCartReport(NOW)

    expect(load.issue).toBeNull()
    expect(load.cart).toEqual(cart)
  })
})
