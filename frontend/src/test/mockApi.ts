/**
 * A pretend API for tests. Each route answers with [status, body]:
 *
 *     const api = mockApi({ 'POST /auth/login': [200, { access_token: 't', user }] })
 *     ...
 *     expect(api.calls('POST /auth/login')[0].body).toEqual({ email: ..., password: ... })
 *
 * By default nobody is signed in (POST /auth/refresh answers 401).
 */
import { vi } from 'vitest'

import type { User } from '@/lib/types'

type Answer = [number, unknown]
type Route = Answer | ((call: Call) => Answer)

export interface Call {
  method: string
  path: string
  body: unknown
  headers: Record<string, string>
}

const DEFAULTS: Record<string, Route> = {
  'POST /auth/refresh': [401, { error: { code: 'unauthorized', message: 'Please sign in.' } }],
  'POST /auth/logout': [204, null],
  'GET /health': [200, { status: 'ok', version: '0.1.0', database: 'ok', time: '' }],
}

export function mockApi(routes: Record<string, Route> = {}) {
  const calls: Call[] = []
  const all = { ...DEFAULTS, ...routes }

  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init = {}) => {
    const url = new URL(String(input), 'http://localhost')
    const call: Call = {
      method: init.method ?? 'GET',
      path: url.pathname.replace(/^\/api\/v1/, '') + url.search,
      body: init.body ? JSON.parse(String(init.body)) : undefined,
      headers: (init.headers as Record<string, string>) ?? {},
    }
    calls.push(call)
    const route = all[`${call.method} ${call.path}`]
    const [status, body] = !route
      ? [404, { error: { code: 'not_found', message: 'Not found' } }]
      : typeof route === 'function'
        ? route(call)
        : route
    return new Response(status === 204 ? null : JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    })
  })

  return {
    calls: (key?: string) =>
      key ? calls.filter((c) => `${c.method} ${c.path}` === key) : calls,
  }
}

export function makeUser(overrides: Partial<User> = {}): User {
  return {
    id: 1,
    email: 'demo.student@example.com',
    display_name: 'Hset',
    role: 'student',
    preferred_lang: 'en',
    jlpt_level: 'N2',
    email_verified: true,
    created_at: '2026-11-30T00:00:00Z',
    ...overrides,
  }
}

/** Routes for "this browser has a saved session for `user`". */
export function signedInAs(user: User): Record<string, Route> {
  return { 'POST /auth/refresh': [200, { access_token: 'access-1', user }] }
}
