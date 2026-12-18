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

/**
 * The email as the server will read it. With the Japanese keyboard (IME) on, letters can
 * come in full-width ("ｄｅｍｏ＠ｅｘａｍｐｌｅ．ｃｏｍ"); NFKC turns them into normal ones.
 */
export function cleanEmail(email: string): string {
  return email.normalize('NFKC').trim()
}

/** Props for email inputs: no auto-capital letter or auto-correct on phones. */
export const EMAIL_INPUT = { autoCapitalize: 'none', autoCorrect: 'off', spellCheck: false } as const
export const MIN_PASSWORD = 8
