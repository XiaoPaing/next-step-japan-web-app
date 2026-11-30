/**
 * Talking to the sign-in API (no React here).
 *
 * The access token lives only in memory, so a page reload forgets it. The
 * refresh token is in an HttpOnly cookie, so after a reload we call /auth/refresh
 * and get a new access token. That's how "stay signed in" works.
 *
 * /auth/refresh and /auth/logout also need the X-CSRF-TOKEN header, copied from
 * the readable csrf_refresh_token cookie (protection against other websites).
 */
import { ApiError, request, setAccessToken } from '@/lib/api'
import type { AuthResponse, User } from '@/lib/types'

export function readCookie(name: string): string | null {
  const match = document.cookie.split('; ').find((part) => part.startsWith(`${name}=`))
  return match ? decodeURIComponent(match.slice(name.length + 1)) : null
}

function csrfHeaders(): Record<string, string> {
  const token = readCookie('csrf_refresh_token')
  return token ? { 'X-CSRF-TOKEN': token } : {}
}

let refreshing: Promise<AuthResponse | null> | null = null

/**
 * Ask for a new access token using the refresh cookie.
 * Returns null when there is no valid session (the user is a guest).
 * Several callers at the same moment share one request.
 */
export function refreshSession(): Promise<AuthResponse | null> {
  refreshing ??= request<AuthResponse>('POST', '/auth/refresh', {
    headers: csrfHeaders(),
    noRenew: true,
  })
    .then((result) => {
      setAccessToken(result.access_token)
      return result
    })
    .catch((err: unknown) => {
      setAccessToken(null)
      // 401 = no session. Anything else (server down) is also treated as signed out.
      if (err instanceof ApiError) return null
      throw err
    })
    .finally(() => {
      refreshing = null
    })
  return refreshing
}

export interface SignInData {
  email: string
  password: string
}

export interface SignUpData extends SignInData {
  display_name: string
  preferred_lang: 'en' | 'ja'
  agree_privacy: boolean
}

export async function signIn(data: SignInData): Promise<User> {
  const result = await request<AuthResponse>('POST', '/auth/login', { body: data, noRenew: true })
  setAccessToken(result.access_token)
  return result.user
}

export async function signUp(data: SignUpData): Promise<User> {
  const result = await request<AuthResponse>('POST', '/auth/register', {
    body: data,
    noRenew: true,
  })
  setAccessToken(result.access_token)
  return result.user
}

export async function signOut(): Promise<void> {
  try {
    await request('POST', '/auth/logout', { headers: csrfHeaders(), noRenew: true })
  } finally {
    setAccessToken(null)
  }
}
