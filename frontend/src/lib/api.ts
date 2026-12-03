/**
 * One place for every call to the Flask API.
 *
 *     const health = await api.get<Health>('/health')
 *
 * - Adds the base path /api/v1 (and VITE_API_URL in production).
 * - Sends cookies, and the access token when someone is signed in.
 * - If the access token has expired, gets a new one and retries once, so the
 *   user never notices the 15-minute token lifetime.
 * - Turns the API's error shape {error: {code, message, details}} into an ApiError,
 *   so every screen can handle errors the same way.
 */

export const API_BASE = `${import.meta.env.VITE_API_URL ?? ''}/api/v1`

export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly details?: unknown

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.details = details
  }
}

// ---------- Access token (kept in memory only, never in localStorage) ----------

let accessToken: string | null = null
let renewToken: (() => Promise<string | null>) | null = null

export function setAccessToken(token: string | null) {
  accessToken = token
}

/** The auth code registers how to get a new access token when it expires. */
export function setTokenRenewer(fn: (() => Promise<string | null>) | null) {
  renewToken = fn
}

// ---------- Requests ----------

type Method = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE'

export interface RequestOptions {
  body?: unknown
  signal?: AbortSignal
  headers?: Record<string, string>
  /** Internal: don't try to renew the token (used by the renewal call itself). */
  noRenew?: boolean
}

async function send(method: Method, path: string, options: RequestOptions): Promise<Response> {
  const headers: Record<string, string> = { ...options.headers }
  // A file upload (FormData) sets its own Content-Type; everything else is JSON.
  const isUpload = options.body instanceof FormData
  if (options.body !== undefined && !isUpload) headers['Content-Type'] = 'application/json'
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`
  try {
    return await fetch(`${API_BASE}${path}`, {
      method,
      credentials: 'include',
      headers,
      body:
        options.body === undefined
          ? undefined
          : isUpload
            ? (options.body as FormData)
            : JSON.stringify(options.body),
      signal: options.signal,
    })
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err
    throw new ApiError(0, 'network_error', 'Could not reach the server.')
  }
}

async function toError(response: Response): Promise<ApiError> {
  const data: unknown = await response.json().catch(() => null)
  const error = (data as { error?: { code?: string; message?: string; details?: unknown } })?.error
  return new ApiError(
    response.status,
    error?.code ?? 'http_error',
    error?.message ?? `Request failed (${response.status}).`,
    error?.details,
  )
}

export async function request<T>(
  method: Method,
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  let response = await send(method, path, options)

  if (!response.ok) {
    let error = await toError(response)
    // Access token expired: get a new one and try once more.
    if (error.code === 'token_expired' && !options.noRenew && renewToken) {
      const fresh = await renewToken()
      if (fresh) {
        response = await send(method, path, options)
        if (!response.ok) error = await toError(response)
      }
    }
    if (!response.ok) throw error
  }

  if (response.status === 204) return undefined as T
  return (await response.json().catch(() => undefined)) as T
}

export const api = {
  get: <T>(path: string, signal?: AbortSignal) => request<T>('GET', path, { signal }),
  post: <T>(path: string, body?: unknown) => request<T>('POST', path, { body }),
  patch: <T>(path: string, body?: unknown) => request<T>('PATCH', path, { body }),
  put: <T>(path: string, body?: unknown) => request<T>('PUT', path, { body }),
  delete: <T>(path: string, body?: unknown) => request<T>('DELETE', path, { body }),
  /** Send a file: api.upload('/admin/imports', formData) */
  upload: <T>(path: string, form: FormData) => request<T>('POST', path, { body: form }),
}
