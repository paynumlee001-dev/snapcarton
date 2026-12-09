import type { Currency } from './parse'

const usdFormat = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
const krwFormat = new Intl.NumberFormat('ko-KR', {
  style: 'currency',
  currency: 'KRW',
  maximumFractionDigits: 0,
})

export function formatMoney(value: number, currency: Currency): string {
  const safe = Number.isFinite(value) ? value : 0
  return currency === 'KRW' ? krwFormat.format(Math.round(safe)) : usdFormat.format(safe)
}

/**
 * Money that came from a reference-rate conversion: "≈ $9.09". The mark is what
 * keeps a converted figure from being read as the amount actually charged.
 */
export function formatApproxMoney(value: number, currency: Currency, approximate: boolean): string {
  const text = formatMoney(value, currency)
  return approximate ? `≈ ${text}` : text
}

/** Compact money for tight spots: ₩50,000 / $50 (no trailing .00). */
export function formatMoneyShort(value: number, currency: Currency): string {
  const safe = Number.isFinite(value) ? value : 0
  if (currency === 'KRW') return krwFormat.format(Math.round(safe))
  const rounded = Math.round(safe * 100) / 100
  return Number.isInteger(rounded) ? `$${rounded.toLocaleString('en-US')}` : usdFormat.format(rounded)
}

export function formatNumber(value: number, fractionDigits = 0): string {
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  }).format(Number.isFinite(value) ? value : 0)
}

export function formatPercent(value: number, fractionDigits = 0): string {
  const safe = Number.isFinite(value) ? value : 0
  return `${new Intl.NumberFormat('en-US', {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  }).format(safe)}%`
}

/** Money that is safe to put inside an <input value>. */
export function moneyInputValue(value: number, currency: Currency): string {
  const safe = Number.isFinite(value) ? value : 0
  if (currency === 'KRW') return String(Math.round(safe))
  return (Math.round(safe * 100) / 100).toFixed(2)
}
