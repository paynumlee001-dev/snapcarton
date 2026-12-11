import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import handler from '../api/analyze'
import { SYSTEM_PROMPT, buildUserPrompt } from '../src/lib/prompt'

interface Captured {
  status: number
  body: any
  headers: Record<string, unknown>
}

function mockResponse() {
  const captured: Captured = { status: 200, body: undefined, headers: {} }
  const res = {
    status(code: number) {
      captured.status = code
      return res
    },
    setHeader(name: string, value: unknown) {
      captured.headers[name] = value
    },
    json(payload: unknown) {
      captured.body = payload
    },
  }
  return { res, captured }
}

function request(overrides: Record<string, unknown> = {}) {
  return {
    method: 'POST',
    headers: { 'x-forwarded-for': `10.0.0.${Math.floor(Math.random() * 250)}` },
    body: { image: 'data:image/jpeg;base64,AAAA', currency: 'USD', lang: 'en' },
    ...overrides,
  }
}

function jsonResponse(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

const responsesOk = {
  id: 'resp_123',
  output: [
    {
      type: 'message',
      role: 'assistant',
      content: [{ type: 'output_text', text: '{"currency":"USD","items":[{"name":"Milk","price":4.49}]}' }],
    },
  ],
}

const chatOk = {
  choices: [{ message: { role: 'assistant', content: '{"currency":"USD","items":[{"name":"Milk","price":4.49}]}' } }],
}

describe('api/analyze handler', () => {
  beforeEach(() => {
    delete process.env.XAI_API_KEY
    delete process.env.XAI_MODEL
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('reports the model and whether a server key exists', async () => {
    const { res, captured } = mockResponse()
    process.env.XAI_MODEL = 'grok-test'
    await handler({ method: 'GET', headers: {} } as any, res as any)
    expect(captured.status).toBe(200)
    expect(captured.body).toMatchObject({ ok: true, serverKey: false, model: 'grok-test' })
    expect(captured.headers['Cache-Control']).toBe('no-store')
  })

  it('refuses a scan with no key at all', async () => {
    const { res, captured } = mockResponse()
    await handler(request() as any, res as any)
    expect(captured.status).toBe(401)
    expect(captured.body.error.code).toBe('missing_key')
  })

  it('forwards a BYOK key to the Responses API and returns its text', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(responsesOk))
    vi.stubGlobal('fetch', fetchMock)

    const { res, captured } = mockResponse()
    await handler(request({ headers: { 'x-xai-api-key': 'xai-secret', 'x-forwarded-for': '10.1.0.1' } }) as any, res as any)

    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('https://api.x.ai/v1/responses')
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer xai-secret')

    const payload = JSON.parse(String(init.body))
    expect(payload.model).toBe('grok-4.7')
    expect(payload.instructions).toBe(SYSTEM_PROMPT)
    expect(payload.input[0].content[0].type).toBe('input_image')
    expect(payload.input[0].content[0].image_url).toBe('data:image/jpeg;base64,AAAA')
    expect(payload.store).toBe(false)

    expect(captured.status).toBe(200)
    expect(captured.body).toMatchObject({ ok: true, endpoint: 'responses', model: 'grok-4.7' })
    expect(captured.body.text).toContain('Milk')
    expect(JSON.stringify(captured.body)).not.toContain('xai-secret')
  })

  it('uses a server-side key when one is configured', async () => {
    process.env.XAI_API_KEY = 'xai-server'
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(responsesOk))
    vi.stubGlobal('fetch', fetchMock)

    const { res, captured } = mockResponse()
    await handler(request() as any, res as any)
    expect(captured.status).toBe(200)
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer xai-server')
  })

  it('falls back to Chat Completions when the Responses endpoint is unavailable', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ error: { message: 'not found' } }, 404))
      .mockResolvedValueOnce(jsonResponse(chatOk))
    vi.stubGlobal('fetch', fetchMock)

    const { res, captured } = mockResponse()
    await handler(request({ headers: { 'x-xai-api-key': 'xai-key', 'x-forwarded-for': '10.2.0.1' } }) as any, res as any)

    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect((fetchMock.mock.calls[1] as [string])[0]).toBe('https://api.x.ai/v1/chat/completions')
    const chatPayload = JSON.parse(String((fetchMock.mock.calls[1] as [string, RequestInit])[1].body))
    expect(chatPayload.messages[0].role).toBe('system')
    expect(chatPayload.messages[1].content[0].type).toBe('image_url')

    expect(captured.status).toBe(200)
    expect(captured.body.endpoint).toBe('chat_completions')
  })

  it('retries on the fallback when the primary reply has no text', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ output: [{ type: 'reasoning' }] }))
      .mockResolvedValueOnce(jsonResponse(chatOk))
    vi.stubGlobal('fetch', fetchMock)

    const { res, captured } = mockResponse()
    await handler(request({ headers: { 'x-xai-api-key': 'k', 'x-forwarded-for': '10.3.0.1' } }) as any, res as any)
    expect(captured.body.endpoint).toBe('chat_completions')
  })

  it('does not retry a rejected key on the fallback', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ error: { message: 'bad key' } }, 401))
    vi.stubGlobal('fetch', fetchMock)

    const { res, captured } = mockResponse()
    await handler(request({ headers: { 'x-xai-api-key': 'wrong', 'x-forwarded-for': '10.4.0.1' } }) as any, res as any)

    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(captured.status).toBe(401)
    expect(captured.body.error.code).toBe('invalid_key')
  })

  it('surfaces an upstream rate limit as a readable error', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ error: { message: 'slow down' } }, 429))
    vi.stubGlobal('fetch', fetchMock)

    const { res, captured } = mockResponse()
    await handler(request({ headers: { 'x-xai-api-key': 'k', 'x-forwarded-for': '10.5.0.1' } }) as any, res as any)
    expect(captured.status).toBe(502)
    expect(captured.body.error.code).toBe('rate_limited')
  })

  it('validates the body, the image and the method', async () => {
    const missing = mockResponse()
    await handler(request({ body: {} }) as any, missing.res as any)
    expect(missing.captured.status).toBe(400)
    expect(missing.captured.body.error.code).toBe('missing_image')

    const big = mockResponse()
    const huge = `data:image/jpeg;base64,${'A'.repeat(6_000_010)}`
    await handler(request({ body: { image: huge } }) as any, big.res as any)
    expect(big.captured.status).toBe(413)

    const put = mockResponse()
    await handler(request({ method: 'PUT' }) as any, put.res as any)
    expect(put.captured.status).toBe(405)

    const empty = mockResponse()
    await handler({ method: 'POST', headers: {} } as any, empty.res as any)
    expect(empty.captured.status).toBe(400)
  })

  it('builds the user prompt from the selected display currency', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(responsesOk))
    vi.stubGlobal('fetch', fetchMock)

    const { res, captured } = mockResponse()
    await handler(
      request({
        headers: { 'x-xai-api-key': 'k', 'x-forwarded-for': '10.6.0.1' },
        body: { image: 'data:image/jpeg;base64,AAAA', currency: 'KRW', lang: 'ko' },
      }) as any,
      res as any,
    )

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    const payload = JSON.parse(String(init.body))
    const userText = payload.input[0].content[1].text as string
    expect(userText).toContain('KRW')
    expect(userText).toContain('정상가')
    expect(userText).toContain('상품명')
    expect(userText).not.toContain('Sales tax')
    expect(payload.instructions).toBe(SYSTEM_PROMPT)
    expect(captured.body).toMatchObject({ ok: true, currency: 'KRW' })
  })

  it('keeps USD as the default when the currency is missing or unknown', async () => {
    const fetchMock = vi.fn().mockImplementation(() => Promise.resolve(jsonResponse(responsesOk)))
    vi.stubGlobal('fetch', fetchMock)

    const bodies = [
      { image: 'data:image/jpeg;base64,AAAA', lang: 'en' },
      { image: 'data:image/jpeg;base64,AAAA', lang: 'en', currency: 'EUR' },
      { image: 'data:image/jpeg;base64,AAAA', lang: 'en', currency: 42 },
    ]
    let index = 0
    for (const body of bodies) {
      const { res, captured } = mockResponse()
      await handler(
        request({ headers: { 'x-xai-api-key': 'k', 'x-forwarded-for': `10.7.0.${index + 1}` }, body }) as any,
        res as any,
      )
      expect(captured.body.currency).toBe('USD')
      index += 1
    }

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    const payload = JSON.parse(String(init.body))
    expect(payload.input[0].content[1].text).toContain('Sales tax')
    expect(payload.input[0].content[1].text).not.toContain('정상가')
  })

  it('limits repeated scans from one client', async () => {
    const fetchMock = vi.fn().mockImplementation(() => Promise.resolve(jsonResponse(responsesOk)))
    vi.stubGlobal('fetch', fetchMock)

    const headers = { 'x-xai-api-key': 'k', 'x-forwarded-for': '10.9.9.9' }
    let last = mockResponse()
    for (let index = 0; index < 13; index += 1) {
      last = mockResponse()
      await handler(request({ headers }) as any, last.res as any)
    }
    expect(last.captured.status).toBe(429)
    expect(last.captured.body.error.code).toBe('rate_limited')
    expect(fetchMock).toHaveBeenCalledTimes(12)
  })
})

describe('prompt', () => {
  it('describes the JSON contract and the Korean tag vocabulary', () => {
    expect(SYSTEM_PROMPT).toContain('"listPrice"')
    expect(SYSTEM_PROMPT).toContain('"discountPercent"')
    expect(SYSTEM_PROMPT).toContain('정상가')
    expect(SYSTEM_PROMPT).toContain('할인율')
    expect(SYSTEM_PROMPT).toContain('Never invent')
  })

  it('mentions the expected currency', () => {
    expect(buildUserPrompt('KRW', 'ko')).toContain('KRW')
    expect(buildUserPrompt('USD', 'en')).toContain('USD')
    expect(buildUserPrompt('KRW', 'ko')).toContain('상품명')
    expect(buildUserPrompt('USD', 'en')).not.toContain('상품명')
  })
})
