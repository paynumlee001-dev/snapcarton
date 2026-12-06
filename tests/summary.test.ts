import { describe, expect, it } from 'vitest'
import { scanSummaryText } from '../src/lib/summary'
import type { ScanResult } from '../src/lib/parse'

const usReceipt: ScanResult = {
  currency: 'USD',
  store: "Trader Joe's",
  date: '2026-12-06',
  items: [
    { name: '2% Milk', qty: 1, unit: '1 gal', listPrice: 4.49, discountPercent: 0, price: 4.49 },
    { name: 'Cold Brew Coffee', qty: 2, unit: '32 oz', listPrice: 4.29, discountPercent: 0, price: 4.29 },
    { name: 'Sourdough Bread', qty: 1, unit: '24 oz', listPrice: 5.99, discountPercent: 20, price: 4.79 },
  ],
}

describe('scanSummaryText', () => {
  it('writes one line per product plus the reconciled totals', () => {
    expect(scanSummaryText(usReceipt)).toBe(
      [
        "SnapCartOn — Trader Joe's · 2026-12-06",
        '- 2% Milk (1 gal): $4.49',
        '- Cold Brew Coffee (32 oz): 2 × $4.29 = $8.58',
        '- Sourdough Bread (24 oz): $4.79 (−20%)',
        '3 items · $17.86 · saved $1.20',
      ].join('\n'),
    )
  })

  it('keeps Korean prices in won without decimals', () => {
    const tags: ScanResult = {
      currency: 'KRW',
      store: '이마트',
      date: null,
      items: [{ name: '서울우유', qty: 1, unit: '900ml', listPrice: 2980, discountPercent: 40, price: 1788 }],
    }
    expect(scanSummaryText(tags)).toBe(
      ['SnapCartOn — 이마트', '- 서울우유 (900ml): ₩1,788 (−40%)', '1 items · ₩1,788 · saved ₩1,192'].join('\n'),
    )
  })

  it('leaves out the store header and savings line when there is nothing to show', () => {
    const bare: ScanResult = {
      currency: 'USD',
      store: null,
      date: null,
      items: [{ name: 'Bananas', qty: 1, unit: null, listPrice: 1.99, discountPercent: 0, price: 1.99 }],
    }
    expect(scanSummaryText(bare)).toBe(['SnapCartOn', '- Bananas: $1.99', '1 items · $1.99'].join('\n'))
  })

  it('prints a fractional discount without trailing zeros', () => {
    const line: ScanResult = {
      currency: 'USD',
      store: null,
      date: null,
      items: [{ name: 'Yogurt', qty: 1, unit: '4-pack', listPrice: 5.49, discountPercent: 12.5, price: 4.8 }],
    }
    expect(scanSummaryText(line)).toContain('- Yogurt (4-pack): $4.80 (−12.5%)')
  })
})
