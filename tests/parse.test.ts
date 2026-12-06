import { describe, expect, it } from 'vitest'
import {
  ParseError,
  clampPercent,
  detectCurrency,
  extractJsonText,
  extractResponseText,
  normalizeItem,
  normalizeScanResult,
  parseScanText,
  percentFromPrices,
  priceAfterDiscount,
  roundMoney,
  toNumber,
} from '../src/lib/parse'

describe('toNumber', () => {
  it('reads currency symbols, thousands separators and Korean suffixes', () => {
    expect(toNumber('₩2,980')).toBe(2980)
    expect(toNumber('2,980원')).toBe(2980)
    expect(toNumber('$4.99')).toBe(4.99)
    expect(toNumber('1,299.00')).toBe(1299)
    expect(toNumber('약 3,500원')).toBe(3500)
    expect(toNumber('40%')).toBe(40)
    expect(toNumber(' 12.5 ')).toBe(12.5)
  })

  it('reads a decimal comma but not a thousands comma', () => {
    expect(toNumber('4,99')).toBe(4.99)
    expect(toNumber('12,900')).toBe(12900)
  })

  it('refuses values that are not a single price', () => {
    expect(toNumber('2+1')).toBeNull()
    expect(toNumber('3 x 2.50')).toBeNull()
    expect(toNumber('')).toBeNull()
    expect(toNumber('free')).toBeNull()
    expect(toNumber(null)).toBeNull()
    expect(toNumber(undefined)).toBeNull()
    expect(toNumber(Number.NaN)).toBeNull()
  })

  it('passes finite numbers through', () => {
    expect(toNumber(0)).toBe(0)
    expect(toNumber(-1.5)).toBe(-1.5)
  })
})

describe('money helpers', () => {
  it('rounds by currency', () => {
    expect(roundMoney(1787.6, 'KRW')).toBe(1788)
    expect(roundMoney(4.666, 'USD')).toBe(4.67)
    expect(roundMoney(Number.NaN, 'USD')).toBe(0)
  })

  it('computes a discounted price', () => {
    expect(priceAfterDiscount(5.99, 20, 'USD')).toBe(4.79)
    expect(priceAfterDiscount(2980, 40, 'KRW')).toBe(1788)
    expect(priceAfterDiscount(10, 0, 'USD')).toBe(10)
    expect(priceAfterDiscount(10, 150, 'USD')).toBe(0)
  })

  it('computes the percentage implied by two prices', () => {
    expect(percentFromPrices(5.99, 4.79)).toBe(20)
    expect(percentFromPrices(14.99, 9.99)).toBe(33.4)
    expect(percentFromPrices(0, 1)).toBe(0)
  })

  it('clamps percentages', () => {
    expect(clampPercent(-5)).toBe(0)
    expect(clampPercent(140)).toBe(100)
    expect(clampPercent(Number.NaN)).toBe(0)
  })
})

describe('normalizeItem', () => {
  it('derives the paid price from a regular price and a discount rate', () => {
    const item = normalizeItem({ name: 'Sourdough Bread', listPrice: 5.99, discountPercent: 20 }, 'USD')
    expect(item).not.toBeNull()
    expect(item?.price).toBe(4.79)
    expect(item?.discountPercent).toBe(20)
    expect(item?.qty).toBe(1)
  })

  it('derives the discount rate from a regular price and a paid price', () => {
    const item = normalizeItem({ name: 'Salmon', originalPrice: 14.99, salePrice: 9.99 }, 'USD')
    expect(item?.price).toBe(9.99)
    expect(item?.discountPercent).toBe(33.4)
  })

  it('derives the regular price when only a paid price and a rate are given', () => {
    const item = normalizeItem({ name: '등심', price: 6860, discountPercent: 30 }, 'KRW')
    expect(item?.listPrice).toBe(9800)
    expect(item?.price).toBe(6860)
  })

  it('reads Korean shelf-tag keys', () => {
    const item = normalizeItem(
      { name: '제주 삼겹살', 정상가: '2,980원', 판매가: '1,788원', 할인율: '40%', unit: '100 g' },
      'KRW',
    )
    expect(item).toMatchObject({ name: '제주 삼겹살', listPrice: 2980, price: 1788, discountPercent: 40, unit: '100 g' })
  })

  it('divides a line total by the quantity', () => {
    const item = normalizeItem({ name: 'Cold Brew', qty: 2, totalPrice: 8.58 }, 'USD')
    expect(item?.price).toBe(4.29)
    expect(item?.listPrice).toBe(4.29)
  })

  it('keeps the quantity and per-unit price of "2 @ 3.99" style lines', () => {
    const item = normalizeItem({ name: 'Yogurt', qty: 2, price: '1.99' }, 'USD')
    expect(item?.qty).toBe(2)
    expect(item?.price).toBe(1.99)
  })

  it('applies a discount amount when no rate is printed', () => {
    const item = normalizeItem({ name: 'Chicken', listPrice: 8.99, discountAmount: 2.25 }, 'USD')
    expect(item?.price).toBe(6.74)
    expect(item?.discountPercent).toBe(25)
  })

  it('never lets the paid price exceed the regular price', () => {
    const item = normalizeItem({ name: 'Odd row', listPrice: 5, price: 7 }, 'USD')
    expect(item?.price).toBe(5)
    expect(item?.discountPercent).toBe(0)
  })

  it('rejects rows without a usable name or price', () => {
    expect(normalizeItem({ name: '', price: 4.99 }, 'USD')).toBeNull()
    expect(normalizeItem({ price: 4.99 }, 'USD')).toBeNull()
    expect(normalizeItem({ name: 'Free sample' }, 'USD')).toBeNull()
    expect(normalizeItem({ name: 'Zero', listPrice: 0, price: 0 }, 'USD')).toBeNull()
    expect(normalizeItem(null, 'USD')).toBeNull()
    expect(normalizeItem('nope', 'USD')).toBeNull()
  })

  it('clamps a quantity and a rate that the model exaggerated', () => {
    const item = normalizeItem({ name: 'Bulk', price: 1, qty: 5000 }, 'USD')
    expect(item?.qty).toBe(999)
    const odd = normalizeItem({ name: 'Odd', listPrice: 10, discountPercent: 180 }, 'USD')
    expect(odd?.discountPercent).toBe(100)
    expect(odd?.price).toBe(0)
  })

  it('trims long names and whitespace', () => {
    const item = normalizeItem({ name: `  Big   Bag ${'x'.repeat(200)} `, price: 2 }, 'USD')
    expect(item?.name.startsWith('Big Bag')).toBe(true)
    expect((item?.name.length ?? 0) <= 120).toBe(true)
  })
})

describe('normalizeScanResult', () => {
  const items = [{ name: 'Milk', price: 4.49 }]

  it('detects the currency from the model reply', () => {
    expect(normalizeScanResult({ currency: 'KRW', items }, 'USD').currency).toBe('KRW')
    expect(normalizeScanResult({ currency: '₩', items }, 'USD').currency).toBe('KRW')
    expect(normalizeScanResult({ currency: '$', items }, 'KRW').currency).toBe('USD')
    expect(normalizeScanResult({ items }, 'KRW').currency).toBe('KRW')
  })

  it('unwraps a nested result object', () => {
    const result = normalizeScanResult({ result: { store: 'GS25', items } }, 'KRW')
    expect(result.store).toBe('GS25')
    expect(result.items).toHaveLength(1)
  })

  it('accepts a bare array of items', () => {
    expect(normalizeScanResult(items, 'USD').items).toHaveLength(1)
  })

  it('throws no_items when nothing usable is found', () => {
    expect(() => normalizeScanResult({ items: [] }, 'USD')).toThrowError(ParseError)
    try {
      normalizeScanResult({ items: [{ name: '' }] }, 'USD')
    } catch (error) {
      expect((error as ParseError).code).toBe('no_items')
    }
  })

  it('caps the number of items', () => {
    const many = Array.from({ length: 75 }, (_, index) => ({ name: `Item ${index}`, price: 1 }))
    expect(normalizeScanResult({ items: many }, 'USD').items).toHaveLength(60)
  })

  it('keeps a clean store name and an ISO date only', () => {
    const result = normalizeScanResult({ store: '  Greenfield  Market ', date: '12/04/2026', items }, 'USD')
    expect(result.store).toBe('Greenfield Market')
    expect(result.date).toBeNull()
    expect(normalizeScanResult({ date: '2026-12-04', items }, 'USD').date).toBe('2026-12-04')
  })

  it('coerces string prices written the way people write them', () => {
    const result = normalizeScanResult(
      { currency: 'KRW', items: [{ name: '딸기', 정상가: '12,900원', 판매가: '9,675원' }] },
      'USD',
    )
    expect(result.items[0]).toMatchObject({ listPrice: 12900, price: 9675, discountPercent: 25 })
  })
})

describe('extractJsonText', () => {
  it('reads a fenced block', () => {
    const text = 'Here you go:\n```json\n{"items":[{"name":"Milk","price":4.49}]}\n```\nEnjoy!'
    expect(JSON.parse(extractJsonText(text)).items).toHaveLength(1)
  })

  it('reads JSON surrounded by prose', () => {
    const text = 'Sure. {"items":[{"name":"Milk","price":4.49}]} — that is all.'
    expect(JSON.parse(extractJsonText(text)).items).toHaveLength(1)
  })

  it('reads a bare array', () => {
    expect(JSON.parse(extractJsonText('[{"name":"Milk","price":4.49}]'))).toHaveLength(1)
  })

  it('throws for empty or non-JSON replies', () => {
    expect(() => extractJsonText('   ')).toThrowError(ParseError)
    expect(() => extractJsonText('I cannot read this photo.')).toThrowError(ParseError)
  })
})

describe('parseScanText', () => {
  it('parses a full model reply end to end', () => {
    const reply = `\`\`\`json
{
  "store": "Greenfield Market",
  "date": "2026-12-04",
  "currency": "USD",
  "items": [
    { "name": "Organic Bananas", "qty": 1, "unit": "1 lb", "listPrice": 1.99, "discountPercent": 0, "price": 1.99 },
    { "name": "Sourdough Bread", "qty": 1, "unit": "24 oz", "listPrice": 5.99, "discountPercent": 20 },
    { "name": "Cold Brew Coffee", "qty": 2, "unit": "32 oz", "listPrice": 4.29, "price": 4.29 }
  ]
}
\`\`\``
    const result = parseScanText(reply, 'KRW')
    expect(result.currency).toBe('USD')
    expect(result.store).toBe('Greenfield Market')
    expect(result.items).toHaveLength(3)
    expect(result.items[1]?.price).toBe(4.79)
    expect(result.items[2]?.qty).toBe(2)
  })

  it('reports bad JSON separately from missing items', () => {
    expect(() => parseScanText('{"items": [')).toThrowError(ParseError)
    try {
      parseScanText('{"items": [')
    } catch (error) {
      expect((error as ParseError).code).toBe('bad_json')
    }
  })
})

describe('extractResponseText', () => {
  it('reads the Responses API output shape', () => {
    const payload = {
      id: 'resp_1',
      output: [
        { type: 'reasoning', summary: [] },
        {
          type: 'message',
          role: 'assistant',
          content: [{ type: 'output_text', text: '{"items":[]}' }],
        },
      ],
    }
    expect(extractResponseText(payload)).toBe('{"items":[]}')
  })

  it('reads the Chat Completions shape', () => {
    const payload = { choices: [{ message: { role: 'assistant', content: '{"items":[]}' } }] }
    expect(extractResponseText(payload)).toBe('{"items":[]}')
  })

  it('reads array content parts and output_text shortcuts', () => {
    expect(
      extractResponseText({ choices: [{ message: { content: [{ type: 'text', text: 'a' }, { type: 'text', text: 'b' }] } }] }),
    ).toBe('a\nb')
    expect(extractResponseText({ output_text: '{"items":[]}' })).toBe('{"items":[]}')
  })

  it('returns an empty string when there is no text', () => {
    expect(extractResponseText(null)).toBe('')
    expect(extractResponseText({})).toBe('')
    expect(extractResponseText({ output: [{ type: 'reasoning' }] })).toBe('')
  })
})

describe('detectCurrency', () => {
  it('maps common spellings', () => {
    expect(detectCurrency('won', 'USD')).toBe('KRW')
    expect(detectCurrency('원', 'USD')).toBe('KRW')
    expect(detectCurrency('dollars', 'KRW')).toBe('USD')
    expect(detectCurrency('EUR', 'KRW')).toBe('KRW')
  })
})
