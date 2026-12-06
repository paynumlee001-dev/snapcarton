import { cartTotals } from './cart'
import { formatMoney } from './format'
import type { ScanResult } from './parse'

/**
 * A plain-text copy of a scan result: one line per product plus the totals.
 * It is what the "Copy list" button puts on the clipboard, so a scan can go
 * straight into a shopping list, a note or a message to whoever is at the store.
 */
export function scanSummaryText(result: ScanResult): string {
  const totals = cartTotals(result.items, result.currency)
  const where = [result.store, result.date].filter((part) => Boolean(part)).join(' · ')
  const lines: string[] = [where ? `SnapCartOn — ${where}` : 'SnapCartOn']

  for (const item of result.items) {
    const unit = item.unit ? ` (${item.unit})` : ''
    const qty = item.qty > 1 ? `${item.qty} × ` : ''
    const price = formatMoney(item.price, result.currency)
    const was = item.discountPercent > 0 ? ` (−${trimPercent(item.discountPercent)}%)` : ''
    const line = item.qty > 1 ? `${qty}${price} = ${formatMoney(item.price * item.qty, result.currency)}` : price
    lines.push(`- ${item.name}${unit}: ${line}${was}`)
  }

  const saved = totals.savings > 0 ? ` · saved ${formatMoney(totals.savings, result.currency)}` : ''
  lines.push(`${totals.rows} items · ${formatMoney(totals.paid, result.currency)}${saved}`)
  return lines.join('\n')
}

function trimPercent(value: number): string {
  return Number.isInteger(value) ? String(value) : String(Math.round(value * 10) / 10)
}
