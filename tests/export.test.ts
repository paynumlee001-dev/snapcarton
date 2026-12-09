import { describe, expect, it } from 'vitest'
import {
  EXPORT_SCHEMA_VERSION,
  escapeCsvCell,
  exportFileName,
  itemsToCsv,
  itemsToJson,
  type ExportItem,
} from '../src/lib/export'
import { downloadTextFile, type DownloadScope } from '../src/lib/download'
import type { ScanItem } from '../src/lib/parse'

const usItems: ScanItem[] = [
  { name: '2% Milk', qty: 1, unit: '1 gal', listPrice: 4.49, discountPercent: 0, price: 4.49 },
  { name: 'Sourdough Bread', qty: 2, unit: '24 oz', listPrice: 5.99, discountPercent: 20, price: 4.79 },
]

const krItems: ScanItem[] = [
  { name: '서울우유', qty: 1, unit: '900ml', listPrice: 2980, discountPercent: 40, price: 1788 },
]

const header = 'Name,Quantity,Unit,List price,Discount %,Unit price,Line total,Line list total'

describe('itemsToCsv', () => {
  it('starts with a UTF-8 BOM and writes CRLF rows', () => {
    const csv = itemsToCsv(usItems, 'USD')
    expect(csv.startsWith('\uFEFF')).toBe(true)
    expect(csv.charCodeAt(0)).toBe(0xfeff)
    expect(csv).toBe(
      `\uFEFF${header}\r\n` +
        '2% Milk,1,1 gal,4.49,0,4.49,4.49,4.49\r\n' +
        'Sourdough Bread,2,24 oz,5.99,20,4.79,9.58,11.98\r\n',
    )
  })

  it('keeps Korean names and won amounts as integers', () => {
    const csv = itemsToCsv(krItems, 'KRW')
    expect(csv).toContain('\uFEFF')
    expect(csv).toContain('서울우유,1,900ml,2980,40,1788,1788,2980')
  })

  it('quotes commas, quotes and newlines per RFC 4180', () => {
    const tricky: ScanItem[] = [
      {
        name: 'Milk, "organic"\n1 L',
        qty: 1,
        unit: null,
        listPrice: 3,
        discountPercent: 12.5,
        price: 2.63,
      },
    ]
    const csv = itemsToCsv(tricky, 'USD')
    expect(csv).toContain('"Milk, ""organic""\n1 L",1,,3.00,12.5,2.63,2.63,3.00')
  })

  it('escapes a lone quote and a lone comma', () => {
    expect(escapeCsvCell('5" box')).toBe('"5"" box"')
    expect(escapeCsvCell('Milk, 2%')).toBe('"Milk, 2%"')
    expect(escapeCsvCell('plain')).toBe('plain')
    expect(escapeCsvCell('')).toBe('')
  })

  it('neutralises text a spreadsheet would run as a formula', () => {
    expect(escapeCsvCell('=1+1')).toBe("'=1+1")
    expect(escapeCsvCell('+SUM(A1)')).toBe("'+SUM(A1)")
    expect(escapeCsvCell('@cmd')).toBe("'@cmd")
    expect(escapeCsvCell('=HYPERLINK("x","y")')).toBe('"\'=HYPERLINK(""x"",""y"")"')
  })

  it('writes only the header for an empty list, and can skip the BOM', () => {
    expect(itemsToCsv([], 'KRW')).toBe(`\uFEFF${header}\r\n`)
    expect(itemsToCsv(usItems, 'USD', { bom: false }).startsWith('\uFEFF')).toBe(false)
  })

  it('rounds quantities and falls back to one for bad input', () => {
    const odd = [{ ...usItems[0], qty: 2.6 }]
    expect(itemsToCsv(odd, 'USD')).toContain('2% Milk,3,1 gal,4.49,0,4.49,13.47,13.47')
    const broken = [{ ...usItems[0], qty: Number.NaN }]
    expect(itemsToCsv(broken, 'USD')).toContain('2% Milk,1,1 gal,4.49,0,4.49,4.49,4.49')
  })
})

describe('itemsToJson', () => {
  it('carries metadata, items and reconciled totals', () => {
    const json = itemsToJson(usItems, {
      source: 'scan',
      currency: 'USD',
      store: "Trader Joe's",
      date: '2026-12-06',
      now: new Date('2026-12-08T07:05:00Z'),
    })
    expect(json.startsWith('\uFEFF')).toBe(false)
    expect(json.endsWith('\n')).toBe(true)

    const doc = JSON.parse(json)
    expect(doc).toMatchObject({
      app: 'SnapCartOn',
      schemaVersion: EXPORT_SCHEMA_VERSION,
      exportedAt: '2026-12-08T07:05:00.000Z',
      source: 'scan',
      currency: 'USD',
      store: "Trader Joe's",
      date: '2026-12-06',
      target: null,
      totals: { rows: 2, units: 3, list: 16.47, paid: 14.07, savings: 2.4, savingsPercent: 14.6 },
    })

    const bread: ExportItem = doc.items[1]
    expect(bread).toEqual({
      name: 'Sourdough Bread',
      qty: 2,
      unit: '24 oz',
      listPrice: 5.99,
      unitPrice: 4.79,
      discountPercent: 20,
      lineTotal: 9.58,
      lineListTotal: 11.98,
    })
  })

  it('exports a cart with its target and keeps won as integers', () => {
    const doc = JSON.parse(
      itemsToJson(krItems, {
        source: 'cart',
        currency: 'KRW',
        target: 50000,
        now: new Date('2026-12-08T07:05:00Z'),
      }),
    )
    expect(doc.source).toBe('cart')
    expect(doc.target).toBe(50000)
    expect(doc.store).toBeNull()
    expect(doc.items[0]).toMatchObject({
      name: '서울우유',
      listPrice: 2980,
      unitPrice: 1788,
      lineTotal: 1788,
      lineListTotal: 2980,
    })
    expect(doc.totals).toMatchObject({ paid: 1788, list: 2980, savings: 1192 })
  })

  it('writes zero totals and no items for an empty list', () => {
    const doc = JSON.parse(itemsToJson([], { source: 'cart', currency: 'USD' }))
    expect(doc.items).toEqual([])
    expect(doc.totals).toEqual({ rows: 0, units: 0, list: 0, paid: 0, savings: 0, savingsPercent: 0 })
    expect(typeof doc.exportedAt).toBe('string')
  })

  it('records that converted amounts came from the reference rate', () => {
    const shown = [
      { name: '우유', qty: 1, unit: '900ml', listPrice: 11.36, discountPercent: 20, price: 9.09 },
    ]
    const doc = JSON.parse(
      itemsToJson(shown, {
        source: 'cart',
        currency: 'USD',
        target: 50,
        rate: 1320,
        converted: true,
        now: new Date('2026-12-09T07:05:00Z'),
      }),
    )
    expect(doc.currency).toBe('USD')
    expect(doc.conversion).toEqual({ base: 'KRW', display: 'USD', rate: 1320, approximate: true })
    expect(doc.items[0]).toMatchObject({ unitPrice: 9.09, lineTotal: 9.09 })
    expect(doc.totals.paid).toBe(9.09)
  })

  it('leaves conversion empty for scan items, which are the amounts as printed', () => {
    const doc = JSON.parse(itemsToJson(usItems, { source: 'scan', currency: 'USD' }))
    expect(doc.conversion).toBeNull()
  })
})

describe('exportFileName', () => {
  it('stamps the local date and minute', () => {
    const at = new Date(2026, 11, 8, 16, 5)
    expect(exportFileName('cart', 'csv', at)).toBe('snapcarton-cart-20261208-1605.csv')
    expect(exportFileName('scan', 'json', at)).toBe('snapcarton-scan-20261208-1605.json')
  })
})

function fakeScope() {
  const calls: string[] = []
  let created: Blob | null = null
  const anchor = {
    href: '',
    download: '',
    rel: '',
    style: {} as Record<string, string>,
    click() {
      calls.push('click')
    },
    remove() {
      calls.push('remove')
    },
  }
  const scope = {
    document: {
      createElement(tag: string) {
        calls.push(`createElement:${tag}`)
        return anchor
      },
      body: {
        appendChild(node: unknown) {
          calls.push(node === anchor ? 'append:anchor' : 'append:other')
        },
      },
    },
    url: {
      createObjectURL(blob: Blob) {
        created = blob
        calls.push('createObjectURL')
        return 'blob:snapcarton-1'
      },
      revokeObjectURL(url: string) {
        calls.push(`revokeObjectURL:${url}`)
      },
    },
  } as unknown as DownloadScope

  return { calls, anchor, scope, blob: () => created }
}

describe('downloadTextFile', () => {
  it('clicks a hidden anchor with the right name and releases the blob URL', async () => {
    const fake = fakeScope()
    downloadTextFile('snapcarton-cart-20261208-1605.csv', '\uFEFFname\r\n우유\r\n', 'text/csv;charset=utf-8', fake.scope)

    expect(fake.calls).toEqual([
      'createObjectURL',
      'createElement:a',
      'append:anchor',
      'click',
      'remove',
      'revokeObjectURL:blob:snapcarton-1',
    ])
    expect(fake.anchor.download).toBe('snapcarton-cart-20261208-1605.csv')
    expect(fake.anchor.href).toBe('blob:snapcarton-1')
    expect(fake.anchor.style.display).toBe('none')
    expect(fake.blob()?.type).toBe('text/csv;charset=utf-8')
    // The BOM is in the bytes; TextDecoder drops it when reading back.
    const bytes = new Uint8Array(await (fake.blob() as Blob).arrayBuffer())
    expect(Array.from(bytes.slice(0, 3))).toEqual([0xef, 0xbb, 0xbf])
    await expect(fake.blob()?.text()).resolves.toBe('name\r\n우유\r\n')
  })

  it('still removes the anchor and revokes the URL when the click throws', () => {
    const fake = fakeScope()
    fake.anchor.click = () => {
      fake.calls.push('click')
      throw new Error('download blocked')
    }

    expect(() => downloadTextFile('x.json', '{}\n', 'application/json', fake.scope)).toThrow(
      'download blocked',
    )
    expect(fake.calls).toContain('remove')
    expect(fake.calls).toContain('revokeObjectURL:blob:snapcarton-1')
  })
})
