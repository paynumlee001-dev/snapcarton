// Explicit `.js` specifiers: Vercel compiles each function file for the Node ESM
// runtime, where an extensionless relative import fails at cold start
// (ERR_MODULE_NOT_FOUND → FUNCTION_INVOCATION_FAILED). Bundlers and tsc map
// these back to the `.ts` sources, so the same imports work in dev and tests.
import { SYSTEM_PROMPT, buildUserPrompt } from '../src/lib/prompt.js'
import { detectCurrency, extractResponseText, type Currency } from '../src/lib/parse.js'

/**
 * POST /api/analyze — the only server-side piece.
 *
 * The browser never talks to api.x.ai directly: xAI does not allow browser CORS,
 * and the API key must not sit in the client bundle. This function takes a
 * resized photo, calls Grok Vision and returns the raw model text. Parsing and
 * all arithmetic happen in the client, in code covered by unit tests.
 *
 * Key resolution: a server-side XAI_API_KEY wins; otherwise the caller's own key
 * arrives in the x-xai-api-key header (BYOK) and is forwarded, never logged.
 */

const DEFAULT_BASE = 'https://api.x.ai/v1'
const DEFAULT_MODEL = 'grok-4.7'
const MAX_IMAGE_CHARS = 6_000_000 // ~4.5 MB of base64 payload
const UPSTREAM_TIMEOUT_MS = 55_000
const RATE_LIMIT = 12
const RATE_WINDOW_MS = 60_000

interface ApiRequest {
  method?: string
  headers: Record<string, string | string[] | undefined>
  body?: unknown
}

interface ApiResponse {
  status(code: number): ApiResponse
  setHeader(name: string, value: string | string[]): void
  json(payload: unknown): void
}

interface AnalyzeBody {
  image?: unknown
  lang?: unknown
  currency?: unknown
}

type Endpoint = 'responses' | 'chat_completions'

interface UpstreamResult {
  ok: boolean
  status: number
  text: string
  errorCode?: string
  errorMessage?: string
}

const hits = new Map<string, number[]>()

function headerValue(request: ApiRequest, name: string): string {
  const value = request.headers[name] ?? request.headers[name.toLowerCase()]
  if (Array.isArray(value)) return value[0] ?? ''
  return typeof value === 'string' ? value : ''
}

function clientIp(request: ApiRequest): string {
  const forwarded = headerValue(request, 'x-forwarded-for')
  if (forwarded) return forwarded.split(',')[0]?.trim() ?? 'unknown'
  return headerValue(request, 'x-real-ip') || 'unknown'
}

/** Small per-instance limiter: enough to stop a runaway loop, not a security boundary. */
function rateLimited(ip: string): boolean {
  const now = Date.now()
  const windowStart = now - RATE_WINDOW_MS
  const recent = (hits.get(ip) ?? []).filter((time) => time > windowStart)
  if (recent.length >= RATE_LIMIT) {
    hits.set(ip, recent)
    return true
  }
  recent.push(now)
  hits.set(ip, recent)
  if (hits.size > 500) {
    for (const [key, times] of hits) {
      if (!times.some((time) => time > windowStart)) hits.delete(key)
    }
  }
  return false
}

function modelId(): string {
  const configured = (process.env.XAI_MODEL ?? '').trim()
  return configured || DEFAULT_MODEL
}

/** Overridable so a proxy or a local mock can stand in for api.x.ai. */
function apiBase(): string {
  const configured = (process.env.XAI_API_BASE ?? '').trim()
  return (configured || DEFAULT_BASE).replace(/\/+$/, '')
}

async function readUpstream(response: Response): Promise<UpstreamResult> {
  let payload: unknown = null
  const raw = await response.text().catch(() => '')
  if (raw) {
    try {
      payload = JSON.parse(raw)
    } catch {
      payload = null
    }
  }

  if (!response.ok) {
    const body = payload as { error?: { message?: string; code?: string } } | null
    return {
      ok: false,
      status: response.status,
      text: '',
      errorCode: body?.error?.code,
      errorMessage: body?.error?.message ?? raw.slice(0, 300),
    }
  }

  const text = extractResponseText(payload)
  return { ok: text.trim().length > 0, status: response.status, text }
}

async function callResponses(
  apiKey: string,
  model: string,
  image: string,
  prompt: string,
): Promise<UpstreamResult> {
  const response = await fetch(`${apiBase()}/responses`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      instructions: SYSTEM_PROMPT,
      input: [
        {
          role: 'user',
          content: [
            { type: 'input_image', image_url: image, detail: 'high' },
            { type: 'input_text', text: prompt },
          ],
        },
      ],
      store: false,
      temperature: 0,
    }),
    signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
  })
  return readUpstream(response)
}

async function callChatCompletions(
  apiKey: string,
  model: string,
  image: string,
  prompt: string,
): Promise<UpstreamResult> {
  const response = await fetch(`${apiBase()}/chat/completions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        {
          role: 'user',
          content: [
            { type: 'image_url', image_url: { url: image, detail: 'high' } },
            { type: 'text', text: prompt },
          ],
        },
      ],
      temperature: 0,
      stream: false,
    }),
    signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
  })
  return readUpstream(response)
}

function errorCodeForStatus(status: number): string {
  if (status === 401 || status === 403) return 'invalid_key'
  if (status === 429) return 'rate_limited'
  if (status === 400 || status === 422) return 'bad_request'
  return 'api_error'
}

export default async function handler(request: ApiRequest, response: ApiResponse): Promise<void> {
  response.setHeader('Cache-Control', 'no-store')

  const model = modelId()
  const serverKey = (process.env.XAI_API_KEY ?? '').trim()

  if ((request.method ?? 'GET').toUpperCase() === 'GET') {
    response.status(200).json({ ok: true, serverKey: Boolean(serverKey), model })
    return
  }

  if ((request.method ?? '').toUpperCase() !== 'POST') {
    response.setHeader('Allow', 'GET, POST')
    response.status(405).json({ ok: false, error: { code: 'method_not_allowed' } })
    return
  }

  const body = request.body as AnalyzeBody | undefined
  if (!body || typeof body !== 'object') {
    response.status(400).json({ ok: false, error: { code: 'bad_body' } })
    return
  }

  const image = typeof body.image === 'string' ? body.image : ''
  if (!image.startsWith('data:image/')) {
    response.status(400).json({ ok: false, error: { code: 'missing_image' } })
    return
  }
  if (image.length > MAX_IMAGE_CHARS) {
    response.status(413).json({ ok: false, error: { code: 'image_too_large' } })
    return
  }

  const apiKey = headerValue(request, 'x-xai-api-key').trim() || serverKey
  if (!apiKey) {
    response.status(401).json({ ok: false, error: { code: 'missing_key' } })
    return
  }

  if (rateLimited(clientIp(request))) {
    response.status(429).json({ ok: false, error: { code: 'rate_limited' } })
    return
  }

  // The cart's display currency is a hint, not a fact: the model still reports
  // the currency printed on the photo. A missing or unknown value keeps the
  // pre-5th behaviour (USD).
  const currency: Currency = detectCurrency(body.currency, 'USD')
  const lang = body.lang === 'ko' ? 'ko' : 'en'
  const prompt = buildUserPrompt(currency, lang)

  try {
    // Responses API is xAI's primary, non-deprecated interface. Chat Completions
    // is kept as a fallback for older gateways and OpenAI-compatible proxies.
    let endpoint: Endpoint = 'responses'
    let result = await callResponses(apiKey, model, image, prompt)

    // A rejected key or an exhausted rate limit will fail the same way on the
    // fallback, so only retry when the endpoint itself or the reply was unusable.
    const worthRetrying =
      !result.ok && result.status !== 401 && result.status !== 403 && result.status !== 429
    if (worthRetrying) {
      const fallback = await callChatCompletions(apiKey, model, image, prompt)
      if (fallback.ok) {
        endpoint = 'chat_completions'
        result = fallback
      }
    }

    if (!result.ok) {
      if (result.status === 401 || result.status === 403) {
        response.status(401).json({ ok: false, error: { code: 'invalid_key' } })
        return
      }
      console.error('[snapcarton] xAI error', result.status, result.errorCode ?? '')
      response.status(502).json({
        ok: false,
        error: {
          code: errorCodeForStatus(result.status),
          message: result.errorMessage ?? 'The model call failed.',
        },
      })
      return
    }

    response.status(200).json({ ok: true, text: result.text, model, endpoint, currency })
  } catch (error) {
    const isTimeout = error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError')
    console.error('[snapcarton] analyze failed', isTimeout ? 'timeout' : String(error).slice(0, 200))
    response.status(isTimeout ? 504 : 502).json({
      ok: false,
      error: { code: isTimeout ? 'timeout' : 'network' },
    })
  }
}
