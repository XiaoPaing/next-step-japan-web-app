import { useSearchParams } from 'react-router'

/**
 * Where to go after signing in. Only our own pages are allowed, so a link like
 * /signin?next=https://evil.example can't send the user to another website.
 */
export function useNextPath(): string {
  const [params] = useSearchParams()
  const next = params.get('next')
  return next && next.startsWith('/') && !next.startsWith('//') ? next : '/'
}

export const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/
export const MIN_PASSWORD = 8
