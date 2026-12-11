import { describe, expect, it } from 'vitest'
import { detectCurrency, normalizeScanResult, parseScanText, toNumber } from '../src/lib/parse'

describe('toNumber with currency marks and separators', () => {
  it('reads won amounts with a space, a code or a full-width sign', () => {
    expect(toNumber('₩ 12,900')).toBe(12900)
    expect(toNumber('₩12,900')).toBe(12900)
    expect(toNumber('KRW 12,900')).toBe(12900)
    expect(toNumber('KRW12,900')).toBe(12900)
    expect(toNumber('12,900 KRW')).toBe(12900)
    expect(toNumber('￦12,900')).toBe(12900)
    expect(toNumber('１２,９００원')).toBe(12900)
    expect(toNumber('₩1,000원')).toBe(1000)
  })

  it('reads dollar amounts with a code, a space or a full-width sign', () => {
    expect(toNumber('$ 1,299.00')).toBe(1299)
    expect(toNumber('US$4.99')).toBe(4.99)
    expect(toNumber('USD$4.99')).toBe(4.99)
    expect(toNumber('USD 12.99')).toBe(12.99)
    expect(toNumber('12.99 USD')).toBe(12.99)
    expect(toNumber('＄4.99')).toBe(4.99)
    expect(toNumber('$0.99')).toBe(0.99)
  })

  it('reads a currency-marked thousands comma without dropping digits', () => {
    expect(toNumber('$1,234,567.89')).toBe(1234567.89)
    expect(toNumber('₩1,234,567')).toBe(1234567)
  })

  it('refuses a range or two amounts instead of gluing them together', () => {
    expect(toNumber('1,000원~2,000원')).toBeNull()
    expect(toNumber('₩1,000 ~ ₩2,000')).toBeNull()
    expect(toNumber('$1.99 / $2.49')).toBeNull()
    expect(toNumber('$1.99/$2.49')).toBeNull()
    expect(toNumber('1,000–2,000원')).toBeNull()
  })

  it('refuses bundle shapes that are not one price', () => {
    expect(toNumber('3 for $6.00')).toBeNull()
    expect(toNumber('2 @ 3.99')).toBeNull()
    expect(toNumber('2/5')).toBeNull()
  })

  it('still reads an ordinary price with a currency word around it', () => {
    expect(toNumber('₩ 2,980 원')).toBe(2980)
    expect(toNumber('price: $4.99')).toBe(4.99)
    expect(toNumber('(2,980원)')).toBe(2980)
  })
})

describe('detectCurrency with messy labels', () => {
  it('reads a code with a sign or a name next to it', () => {
    expect(detectCurrency('KRW (₩)', 'USD')).toBe('KRW')
    expect(detectCurrency('Korean won', 'USD')).toBe('KRW')
    expect(detectCurrency('￦', 'USD')).toBe('KRW')
    expect(detectCurrency('원화', 'USD')).toBe('KRW')
    expect(detectCurrency('USD ($)', 'KRW')).toBe('USD')
    expect(detectCurrency('US$', 'KRW')).toBe('USD')
    expect(detectCurrency(' usd ', 'KRW')).toBe('USD')
  })

  it('keeps the fallback for a currency this app cannot total', () => {
    expect(detectCurrency('EUR', 'KRW')).toBe('KRW')
    expect(detectCurrency('¥', 'USD')).toBe('USD')
    expect(detectCurrency('', 'USD')).toBe('USD')
    expect(detectCurrency(undefined, 'USD')).toBe('USD')
    expect(detectCurrency(42, 'KRW')).toBe('KRW')
  })
})

describe('scan parsing end to end with currency marks', () => {
  it('keeps KRW canonical amounts when a Korean receipt prints symbols', () => {
    const reply = JSON.stringify({
      store: 'GS25',
      currency: 'KRW (₩)',
      items: [
        { name: '제주 삼겹살', 정상가: '₩2,980', 판매가: '1,788원', 할인율: '40%' },
        { name: '바나나우유', price: '1,700원', qty: '2' },
      ],
    })
    const result = parseScanText(reply, 'USD')
    expect(result.currency).toBe('KRW')
    expect(result.items[0]).toMatchObject({ listPrice: 2980, price: 1788, discountPercent: 40 })
    expect(result.items[1]).toMatchObject({ price: 1700, qty: 2 })
  })

  it('keeps USD cents when a US receipt prints a code', () => {
    const result = normalizeScanResult(
      {
        currency: 'USD',
        items: [
          { name: 'Milk', price: 'USD 4.99' },
          { name: 'Coffee', listPrice: '$12.99', price: '$9.99' },
        ],
      },
      'KRW',
    )
    expect(result.currency).toBe('USD')
    expect(result.items[0]?.price).toBe(4.99)
    expect(result.items[1]).toMatchObject({ listPrice: 12.99, price: 9.99, discountPercent: 23.1 })
  })
})
