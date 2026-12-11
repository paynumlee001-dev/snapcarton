import { describe, expect, it } from 'vitest'
import { CURRENCY_HINTS, buildUserPrompt } from '../src/lib/prompt'

describe('currency-aware user prompt', () => {
  it('leads with Korean receipt and shelf-tag hints in KRW mode', () => {
    const prompt = buildUserPrompt('KRW', 'en')
    expect(prompt).toContain('Korea')
    expect(prompt).toContain('KRW')
    expect(prompt).toContain('원')
    expect(prompt).toContain('₩')
    expect(prompt).toContain('정상가')
    expect(prompt).toContain('판매가')
    expect(prompt).toContain('할인율')
    expect(prompt).toContain('1+1')
    expect(prompt).toContain('부가세')
    expect(prompt).not.toContain('Sales tax')
    expect(prompt).toContain('"currency": "KRW"')
  })

  it('leads with US receipt hints in USD mode', () => {
    const prompt = buildUserPrompt('USD', 'en')
    expect(prompt).toContain('United States')
    expect(prompt).toContain('USD')
    expect(prompt).toContain('$4.99')
    expect(prompt).toContain('cents')
    expect(prompt).toContain('Sales tax')
    expect(prompt).toContain('2 for $6.00')
    expect(prompt).not.toContain('정상가')
    expect(prompt).toContain('"currency": "USD"')
  })

  it('orders the hints before the closing instructions, in priority order', () => {
    for (const currency of ['KRW', 'USD'] as const) {
      const prompt = buildUserPrompt(currency, 'en')
      const first = prompt.indexOf(`1. ${CURRENCY_HINTS[currency][0]}`)
      const last = prompt.indexOf(`${CURRENCY_HINTS[currency].length}. `)
      expect(first).toBeGreaterThan(-1)
      expect(last).toBeGreaterThan(first)
      expect(last).toBeLessThan(prompt.indexOf('Return the JSON object only'))
      expect(prompt.indexOf('never convert it to another currency')).toBeGreaterThan(last)
    }
  })

  it('tells the model not to convert the printed amounts', () => {
    expect(buildUserPrompt('KRW', 'en')).toContain('never convert it to another currency')
    expect(buildUserPrompt('USD', 'en')).toContain('never convert it to another currency')
    expect(buildUserPrompt('KRW', 'en')).toContain('12,900원 is 12900')
    expect(buildUserPrompt('USD', 'en')).toContain('$1,299.00 is 1299')
  })

  it('adds the Korean name instruction only for Korean', () => {
    expect(buildUserPrompt('KRW', 'ko')).toContain('상품명')
    expect(buildUserPrompt('KRW', 'ko').startsWith(buildUserPrompt('KRW', 'en'))).toBe(true)
    expect(buildUserPrompt('USD', 'en')).not.toContain('상품명')
  })

  it('keeps a distinct, non-empty hint list for each currency', () => {
    expect(CURRENCY_HINTS.KRW.length).toBeGreaterThanOrEqual(4)
    expect(CURRENCY_HINTS.USD.length).toBeGreaterThanOrEqual(4)
    expect(CURRENCY_HINTS.KRW).not.toEqual(CURRENCY_HINTS.USD)
  })
})
