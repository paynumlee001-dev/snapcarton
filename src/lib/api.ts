import type { Currency } from './parse'
import type { Lang } from './i18n'

export interface AnalyzeSuccess {
  ok: true
  text: string
  model: string
  endpoint: 'responses' | 'chat_completions'
}

export interface ServerStatus {
  serverKey: boolean
  model: string
}

export class ApiError extends Error {
  readonly code: string
  readonly status: number

  constructor(code: string, status: number, message?: string) {
    super(message ?? code)
    this.name = 'ApiError'
    this.code = code
    this.status = status
  }
}

async function readJson(response: Response): Promise<unknown> {
  const text = await response.text()
  if (!text) return null
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}

export async function requestScan(params: {
  image: string
  apiKey: string
  lang: Lang
  currency: Currency
  signal?: AbortSignal
}): Promise<AnalyzeSuccess> {
  let response: Response
  try {
    response = await fetch('/api/analyze', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(params.apiKey ? { 'x-xai-api-key': params.apiKey } : {}),
      },
      body: JSON.stringify({
        image: params.image,
        lang: params.lang,
        currency: params.currency,
      }),
      signal: params.signal,
    })
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error
    throw new ApiError('network', 0)
  }

  const payload = await readJson(response)
  if (!response.ok) {
    const body = payload as { error?: { code?: string; message?: string } } | null
    throw new ApiError(body?.error?.code ?? 'scan_failed', response.status, body?.error?.message)
  }
  if (!payload || typeof payload !== 'object' || (payload as { ok?: boolean }).ok !== true) {
    throw new ApiError('bad_response', response.status)
  }

  const success = payload as AnalyzeSuccess & { text?: string }
  if (typeof success.text !== 'string' || !success.text.trim()) {
    throw new ApiError('empty_response', response.status)
  }
  return success
}

/** Detects whether the deployment has a server-side key; null when no backend is reachable. */
export async function requestStatus(signal?: AbortSignal): Promise<ServerStatus | null> {
  try {
    const response = await fetch('/api/analyze', { method: 'GET', signal })
    if (!response.ok) return null
    const payload = (await readJson(response)) as Partial<ServerStatus> | null
    if (!payload) return null
    return {
      serverKey: payload.serverKey === true,
      model: typeof payload.model === 'string' && payload.model ? payload.model : 'grok-4.7',
    }
  } catch {
    return null
  }
}
