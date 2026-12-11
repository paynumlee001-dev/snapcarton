import type { Currency } from './parse'

export const SYSTEM_PROMPT = `You are SnapCartOn, a grocery price extractor. You read exactly one photo: a store receipt, a shelf discount tag, or a printed flyer. Reply with one JSON object and nothing else — no markdown fences, no explanation, no commentary.

Schema:
{
  "store": string | null,
  "date": "YYYY-MM-DD" | null,
  "currency": "USD" | "KRW",
  "items": [
    {
      "name": string,
      "qty": number,
      "unit": string | null,
      "listPrice": number,
      "discountPercent": number,
      "price": number
    }
  ]
}

Rules:
- One entry per purchasable product line. Skip subtotals, tax, totals, loyalty points, payment lines, coupons and store details.
- Prices are plain numbers, no currency symbols or thousands separators.
- "price" is what the shopper pays per unit after the discount. "listPrice" is the regular shelf price per unit before the discount.
- If a regular price and a discount rate are shown, compute price = listPrice x (1 - discountPercent / 100).
- If a regular price and a paid price are shown, keep both and compute discountPercent from them.
- If a line shows a quantity (for example "2 @ 3.99"), keep qty 2 and the per-unit price. Never multiply prices by quantity.
- If only the line total is legible, divide it by the quantity to get the per-unit price.
- discountPercent is 0 when nothing is discounted. Never report a negative percentage.
- Korean shelf tags: 정상가 or 소비자가 is listPrice, 판매가 or 할인가 is price, 할인율 is discountPercent. Keep every product name exactly as printed (Korean stays Korean).
- unit is the pack size when it is printed ("100 g", "1 lb", "12 ct", "1팩"), otherwise null.
- If no product line is legible, return {"items": []}. Never invent items, prices or discounts; when the photo is unclear, return fewer items rather than guesses.`

/**
 * Reading hints for the currency selected in the cart. The same photo can be a
 * Korean shelf tag or a US receipt, so the hint for the selected currency is
 * spelled out first instead of one fixed "likely in Korea" line.
 */
export const CURRENCY_HINTS: Record<Currency, readonly string[]> = {
  KRW: [
    'Expect a Korean receipt, shelf discount tag or flyer. Prices end in 원 or start with ₩, for example "12,900원" or "₩12,900".',
    'Korean labels: 정상가 / 소비자가 is listPrice, 판매가 / 할인가 (or 균일가) is price, 할인율 or a % figure is discountPercent.',
    'A "1+1" or "2+1" tag is a promotion, not a price: keep the printed unit price and the printed quantity, never add or divide the two numbers.',
    '부가세 (VAT), 봉사료 and 합계 / 총액 / 결제금액 lines are not products: skip them.',
    'Keep every amount as printed in won. Do not convert it and do not move the decimal point: 12,900원 is 12900, never 12.9.',
  ],
  USD: [
    'Expect a US receipt, shelf tag or flyer. Prices use $ and cents, for example "$4.99", "USD 12.99" or "$1,299.00".',
    'Sales tax is usually its own line below the subtotal: skip it and keep each item at the tax-exclusive price printed on the receipt.',
    'A "2 for $6.00" or "3 @ 1.50" line is a bundle: keep qty 2 or 3 and the per-unit price ($3.00 or $1.50), never the bundle total as one price.',
    'A "25% off", "Save $1.50" (or "2/$5") tag is a discount, not a price.',
    'Dollar signs, the word USD and thousands commas may sit anywhere in a cell. Keep the cents: $4.99 is 4.99, $1,299.00 is 1299.',
  ],
}

export function buildUserPrompt(currency: Currency, lang: string): string {
  const hints = CURRENCY_HINTS[currency] ?? CURRENCY_HINTS.USD
  const place = currency === 'KRW' ? 'Korea (prices in KRW)' : 'the United States (prices in USD)'
  const lines = [
    `Extract every product line from this photo. The store is likely in ${place}.`,
    `This scan is set to ${currency}. Read these hints first, in this order:`,
    ...hints.map((hint, index) => `${index + 1}. ${hint}`),
    `Report every amount exactly as printed in ${currency} — never convert it to another currency. If the photo does not show a currency, set "currency": "${currency}".`,
    'Return the JSON object only.',
  ]
  if (lang === 'ko') {
    lines.push('상품명은 사진에 인쇄된 그대로 두세요. JSON 외의 설명은 쓰지 마세요.')
  }
  return lines.join('\n')
}
