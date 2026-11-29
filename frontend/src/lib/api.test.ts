import { afterEach, describe, expect, it, vi } from 'vitest'

import { api, ApiError } from './api'

function mockFetch(status: number, body: unknown) {
  return vi.spyOn(globalThis, 'fetch').mockResolvedValue(
    new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    }),
  )
}

afterEach(() => vi.restoreAllMocks())

describe('api client', () => {
  it('calls /api/v1 with cookies and returns the JSON', async () => {
    const fetch = mockFetch(200, { status: 'ok' })

    await expect(api.get('/health')).resolves.toEqual({ status: 'ok' })
    expect(fetch).toHaveBeenCalledWith(
      '/api/v1/health',
      expect.objectContaining({ method: 'GET', credentials: 'include' }),
    )
  })

  it('sends a JSON body', async () => {
    const fetch = mockFetch(201, { id: 1 })

    await api.post('/favorites', { target_type: 'school', target_id: 1 })
    const init = fetch.mock.calls[0][1]!
    expect(init.body).toBe('{"target_type":"school","target_id":1}')
    expect(init.headers).toEqual({ 'Content-Type': 'application/json' })
  })

  it('turns the API error shape into an ApiError', async () => {
    mockFetch(400, { error: { code: 'compare_limit', message: 'You can compare up to 3 items.' } })

    const error = await api.get('/compare').catch((e: unknown) => e)
    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({
      status: 400,
      code: 'compare_limit',
      message: 'You can compare up to 3 items.',
    })
  })

  it('reports a network problem as network_error', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('Failed to fetch'))

    await expect(api.get('/health')).rejects.toMatchObject({ status: 0, code: 'network_error' })
  })
})
