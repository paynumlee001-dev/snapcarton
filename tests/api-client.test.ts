import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError, requestScan } from '../src/lib/api'

function okResponse(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

describe('requestScan', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('sends the selected display currency and language with the photo', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      okResponse({ ok: true, text: '{"items":[]}', model: 'grok-4.7', endpoint: 'responses', currency: 'KRW' }),
    )
    vi.stubGlobal('fetch', fetchMock)

    const result = await requestScan({
      image: 'data:image/jpeg;base64,AAAA',
      apiKey: 'xai-key',
      lang: 'ko',
      currency: 'KRW',
    })

    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('/api/analyze')
    expect(init.method).toBe('POST')
    expect((init.headers as Record<string, string>)['x-xai-api-key']).toBe('xai-key')
    expect(JSON.parse(String(init.body))).toMatchObject({
      image: 'data:image/jpeg;base64,AAAA',
      lang: 'ko',
      currency: 'KRW',
    })
    expect(result.text).toBe('{"items":[]}')
  })

  it('sends USD as USD rather than dropping the field', async () => {
    const fetchMock = vi.fn().mockResolvedValue(okResponse({ ok: true, text: '{"items":[]}', model: 'm', endpoint: 'responses' }))
    vi.stubGlobal('fetch', fetchMock)

    await requestScan({ image: 'data:image/png;base64,AA', apiKey: '', lang: 'en', currency: 'USD' })

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(JSON.parse(String(init.body)).currency).toBe('USD')
    expect((init.headers as Record<string, string>)['x-xai-api-key']).toBeUndefined()
  })

  it('surfaces the server error code and message', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        okResponse({ ok: false, error: { code: 'invalid_key', message: 'bad key' } }, 401),
      ),
    )

    await expect(
      requestScan({ image: 'data:image/jpeg;base64,AAAA', apiKey: 'k', lang: 'en', currency: 'USD' }),
    ).rejects.toMatchObject({ name: 'ApiError', code: 'invalid_key', status: 401, message: 'bad key' })
  })

  it('rejects an empty model reply instead of returning nothing', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(okResponse({ ok: true, text: '   ' })))

    await expect(
      requestScan({ image: 'data:image/jpeg;base64,AAAA', apiKey: 'k', lang: 'en', currency: 'KRW' }),
    ).rejects.toBeInstanceOf(ApiError)
  })
})
