/**
 * Turning whatever Grok Vision says into numbers we can trust.
 *
 * The model is asked for strict JSON, but real receipts are messy and models
 * sometimes wrap JSON in prose or code fences. Everything in this file is pure
 * and unit-tested so the UI never has to guess.
 */

export type Currency = 'KRW' | 'USD'

export interface ScanItem {
  name: string
  qty: number
  unit: string | null
  /** Regular shelf price per unit, before discount. */
  listPrice: number
  /** Percent off the regular price, 0–100. */
  discountPercent: number
  /** Price actually paid per unit, after discount. */
  price: number
}

export interface ScanResult {
  currency: Currency
  store: string | null
  date: string | null
  items: ScanItem[]
}

export type ParseErrorCode = 'empty' | 'no_json' | 'bad_json' | 'no_items'

export class ParseError extends Error {
  readonly code: ParseErrorCode

  constructor(code: ParseErrorCode, message?: string) {
    super(message ?? code)
    this.name = 'ParseError'
    this.code = code
  }
}

export const MAX_ITEMS = 60
const MAX_NAME_LENGTH = 120
const MAX_UNIT_LENGTH = 24

/** Reads a number out of the many shapes receipts and models use. */
export function toNumber(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  if (typeof value !== 'string') return null

  // NFKC folds full-width digits and signs ("１２,９００", "￦" → "₩") to ASCII.
  const raw = value.normalize('NFKC').trim()
  if (!raw) return null
  // "2 for $6": checked before spaces go, so the word keeps its boundaries.
  if (/\bfor\b/i.test(raw)) return null

  let text = raw.replace(/[\s\u00a0\u202f]/g, '')
  // "1+1", "3 @ 1.50", "3 x 2.50" are not a single price.
  if (/[+×@]/.test(text) || /x/i.test(text.replace(/^(usd|krw)/i, ''))) return null
  // "1,000원~2,000원", "$1.99 / $2.49": a range or two amounts, not one price.
  if (
    /\d[\d.,]*(?:원|달러|cents?|usd|krw|won|[₩$€£¥])*\s*(?:~|～|\/|–|—|to)\s*(?:원|달러|cents?|usd|krw|won|[₩$€£¥])*\d/i.test(
      text,
    )
  ) {
    return null
  }

  text = text
    .replace(/[%₩￦$€£¥]/g, '')
    .replace(/원화?|달러|cents?|usd|krw|won/gi, '')
    .replace(/^약/, '')

  text = text.replace(/[^\d.,-]/g, '')
  if (!text) return null

  if (text.includes(',') && text.includes('.')) {
    // 1,299.00 — commas are thousands separators.
    text = text.replace(/,/g, '')
  } else if (/^-?\d{1,3},\d{2}$/.test(text) && !text.includes('.')) {
    // 4,99 — a decimal comma, not 499.
    text = text.replace(',', '.')
  } else {
    text = text.replace(/,/g, '')
  }

  if (!/^-?\d+(\.\d+)?$/.test(text)) return null
  const parsed = Number(text)
  return Number.isFinite(parsed) ? parsed : null
}

export function roundMoney(value: number, currency: Currency): number {
  if (!Number.isFinite(value)) return 0
  return currency === 'KRW' ? Math.round(value) : Math.round(value * 100) / 100
}

export function priceAfterDiscount(
  listPrice: number,
  discountPercent: number,
  currency: Currency,
): number {
  const factor = 1 - clampPercent(discountPercent) / 100
  return roundMoney(listPrice * factor, currency)
}

export function percentFromPrices(listPrice: number, price: number): number {
  if (!(listPrice > 0) || !Number.isFinite(price)) return 0
  const pct = (1 - price / listPrice) * 100
  return Math.round(Math.min(100, Math.max(0, pct)) * 10) / 10
}

export function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.min(100, Math.max(0, value))
}

const LIST_PRICE_KEYS = [
  'listPrice',
  'list_price',
  'originalPrice',
  'original_price',
  'regularPrice',
  'regular_price',
  'msrp',
  'wasPrice',
  'priceBefore',
  'beforePrice',
  '정상가',
  '소비자가',
]

const PAID_PRICE_KEYS = [
  'price',
  'salePrice',
  'sale_price',
  'finalPrice',
  'final_price',
  'discountPrice',
  'discountedPrice',
  'paidPrice',
  'nowPrice',
  'priceAfter',
  'unitPrice',
  '판매가',
  '할인가',
]

const LINE_TOTAL_KEYS = ['totalPrice', 'lineTotal', 'line_total', 'amount', 'total', '합계']

const PERCENT_KEYS = [
  'discountPercent',
  'discount_percent',
  'discountRate',
  'discount_rate',
  'percentOff',
  'percent_off',
  'percent',
  'savingsPercent',
  'rate',
  '할인율',
]

const DISCOUNT_AMOUNT_KEYS = [
  'discountAmount',
  'discount_amount',
  'savings',
  'saved',
  'discountValue',
  'amountOff',
]

function firstDefined(record: Record<string, unknown>, keys: readonly string[]): unknown {
  for (const key of keys) {
    const value = record[key]
    if (value !== undefined && value !== null && value !== '') return value
  }
  return undefined
}

function cleanText(value: unknown, maxLength: number): string | null {
  if (typeof value !== 'string' && typeof value !== 'number') return null
  const text = String(value).replace(/\s+/g, ' ').trim()
  if (!text) return null
  return text.slice(0, maxLength)
}

export function detectCurrency(value: unknown, fallback: Currency): Currency {
  if (typeof value !== 'string') return fallback
  // Models answer with "KRW", "₩", "KRW (₩)", "Korean won" or "US$" — read all of them.
  const text = value.normalize('NFKC').trim().toUpperCase().replace(/\s+/g, ' ')
  if (!text) return fallback
  if (/^(KRW|₩|WON|원|원화|KOREAN WON)$/.test(text)) return 'KRW'
  if (/^(USD|US\$|\$|DOLLAR|DOLLARS|US DOLLAR)$/.test(text)) return 'USD'
  if (/KRW|₩|원화|KOREAN WON/.test(text)) return 'KRW'
  if (/USD|US\$|\$|DOLLAR/.test(text)) return 'USD'
  return fallback
}

/**
 * Normalizes one extracted line. Order of authority:
 * a stated paid price beats a stated percentage, which beats a stated discount amount.
 */
export function normalizeItem(raw: unknown, currency: Currency): ScanItem | null {
  if (!raw || typeof raw !== 'object') return null
  const record = raw as Record<string, unknown>

  const name = cleanText(
    firstDefined(record, ['name', 'item', 'itemName', 'item_name', 'title', 'product', 'description']),
    MAX_NAME_LENGTH,
  )
  if (!name) return null

  let qty = toNumber(firstDefined(record, ['qty', 'quantity', 'count', 'units', 'ea']))
  qty = qty === null || qty < 1 ? 1 : Math.min(999, Math.round(qty))

  const unit = cleanText(firstDefined(record, ['unit', 'size', 'unitLabel', 'unit_label']), MAX_UNIT_LENGTH)

  const lineTotal = toNumber(firstDefined(record, LINE_TOTAL_KEYS))
  let listPrice = toNumber(firstDefined(record, LIST_PRICE_KEYS))
  let price = toNumber(firstDefined(record, PAID_PRICE_KEYS))
  let percentRaw = toNumber(firstDefined(record, PERCENT_KEYS))
  const discountAmount = toNumber(firstDefined(record, DISCOUNT_AMOUNT_KEYS))

  // A receipt line that only shows what was paid for the whole line.
  if (price === null && lineTotal !== null) price = lineTotal / qty
  if (listPrice === null && lineTotal !== null && percentRaw === null) listPrice = lineTotal / qty

  if (listPrice !== null && listPrice <= 0) listPrice = null
  if (price !== null && price < 0) price = null

  let percent = percentRaw === null ? null : clampPercent(percentRaw)

  if (listPrice === null && price !== null) {
    if (percent !== null && percent > 0 && percent < 100) {
      listPrice = price / (1 - percent / 100)
    } else {
      listPrice = price
      percent = 0
    }
  }

  if (price === null && listPrice !== null) {
    if (percent !== null && percent > 0) {
      price = priceAfterDiscount(listPrice, percent, currency)
    } else if (discountAmount !== null && discountAmount > 0) {
      price = listPrice - discountAmount
    } else {
      price = listPrice
      percent = 0
    }
  }

  if (listPrice === null || price === null) return null
  if (listPrice <= 0 || price < 0) return null

  // Guard against inverted data: a paid price can never be above the list price.
  if (price > listPrice * 1.0000001) {
    if (percent !== null && percent > 0) {
      price = priceAfterDiscount(listPrice, percent, currency)
    } else {
      price = roundMoney(listPrice, currency)
      percent = 0
    }
  }

  if (percent === null || (percent === 0 && price < listPrice)) {
    percent = percentFromPrices(listPrice, price)
  }
  percent = clampPercent(percent)

  const roundedList = roundMoney(listPrice, currency)
  let roundedPrice = roundMoney(price, currency)
  if (roundedPrice > roundedList) roundedPrice = roundedList

  return {
    name,
    qty,
    unit,
    listPrice: roundedList,
    discountPercent: percent,
    price: roundedPrice,
  }
}

export function normalizeScanResult(raw: unknown, fallback: Currency): ScanResult {
  if (raw === null || raw === undefined) throw new ParseError('bad_json')

  let root: unknown = raw
  if (Array.isArray(root)) root = { items: root }
  if (!root || typeof root !== 'object') throw new ParseError('bad_json')

  let body = root as Record<string, unknown>
  const nested = body.result ?? body.data ?? body.scan ?? body.receipt
  if (nested && typeof nested === 'object' && !Array.isArray(nested)) {
    const nestedRecord = nested as Record<string, unknown>
    const hasItems = ['items', 'lineItems', 'line_items', 'products', 'entries', 'lines'].some((key) =>
      Array.isArray(nestedRecord[key]),
    )
    if (hasItems) body = nestedRecord
  }

  const currency = detectCurrency(firstDefined(body, ['currency', 'currencyCode', 'currency_code']), fallback)

  const itemsRaw = firstDefined(body, ['items', 'lineItems', 'line_items', 'products', 'entries', 'lines'])
  const list = Array.isArray(itemsRaw) ? itemsRaw : []
  const items: ScanItem[] = []
  for (const entry of list) {
    if (items.length >= MAX_ITEMS) break
    const item = normalizeItem(entry, currency)
    if (item) items.push(item)
  }
  if (items.length === 0) throw new ParseError('no_items')

  const dateText = cleanText(firstDefined(body, ['date', 'purchaseDate', 'purchase_date']), 40)
  const date = dateText && /^\d{4}-\d{2}-\d{2}$/.test(dateText) ? dateText : null

  return {
    currency,
    store: cleanText(firstDefined(body, ['store', 'storeName', 'merchant', 'shop', 'vendor']), 80),
    date,
    items,
  }
}

/** Pulls the JSON object out of a model reply, tolerating fences and chatter. */
export function extractJsonText(text: string): string {
  const trimmed = (text ?? '').trim().replace(/^\uFEFF/, '')
  if (!trimmed) throw new ParseError('empty')

  const fence = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i)
  const candidate = fence && fence[1] ? fence[1].trim() : trimmed

  const objectStart = candidate.indexOf('{')
  const arrayStart = candidate.indexOf('[')
  const startsWithArray = arrayStart !== -1 && (objectStart === -1 || arrayStart < objectStart)

  if (startsWithArray) {
    const arrayEnd = candidate.lastIndexOf(']')
    // An unterminated payload is still JSON we can try to parse (and fail on),
    // which reports bad_json rather than pretending no JSON was present.
    return candidate.slice(arrayStart, arrayEnd > arrayStart ? arrayEnd + 1 : undefined)
  }

  if (objectStart !== -1) {
    const objectEnd = candidate.lastIndexOf('}')
    return candidate.slice(objectStart, objectEnd > objectStart ? objectEnd + 1 : undefined)
  }

  throw new ParseError('no_json')
}

export function parseScanText(text: string, fallback: Currency = 'USD'): ScanResult {
  const json = extractJsonText(text)
  let parsed: unknown
  try {
    parsed = JSON.parse(json)
  } catch {
    throw new ParseError('bad_json')
  }
  return normalizeScanResult(parsed, fallback)
}

/**
 * Reads the assistant text out of either xAI response shape:
 * the Responses API (`output[].content[].text`) or Chat Completions
 * (`choices[].message.content`).
 */
export function extractResponseText(payload: unknown): string {
  if (!payload || typeof payload !== 'object') return ''
  const data = payload as Record<string, unknown>

  if (Array.isArray(data.output)) {
    const chunks: string[] = []
    for (const entry of data.output) {
      if (!entry || typeof entry !== 'object') continue
      const item = entry as Record<string, unknown>
      if (Array.isArray(item.content)) {
        for (const part of item.content) {
          if (!part || typeof part !== 'object') continue
          const piece = part as Record<string, unknown>
          if (typeof piece.text === 'string' && (piece.type === 'output_text' || piece.type === 'text')) {
            chunks.push(piece.text)
          }
        }
      } else if (item.type === 'text' && typeof item.text === 'string') {
        chunks.push(item.text)
      }
    }
    if (chunks.length > 0) return chunks.join('\n')
  }

  if (typeof data.output_text === 'string' && data.output_text.trim()) return data.output_text

  if (Array.isArray(data.choices)) {
    const choice = data.choices[0] as Record<string, unknown> | undefined
    const message = choice?.message as Record<string, unknown> | undefined
    const content = message?.content
    if (typeof content === 'string') return content
    if (Array.isArray(content)) {
      return content
        .map((part) =>
          part && typeof part === 'object' && typeof (part as Record<string, unknown>).text === 'string'
            ? String((part as Record<string, unknown>).text)
            : '',
        )
        .filter(Boolean)
        .join('\n')
    }
  }

  return ''
}
