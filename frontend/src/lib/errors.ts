/**
 * Turn an API error into a message in the user's language.
 *
 * The API sends a stable `code` (e.g. "invalid_credentials"). If en.json / ja.json
 * has a text for "errors.<code>", we show that; otherwise a general message.
 */
import type { TFunction } from 'i18next'

import { ApiError } from './api'

export function errorMessage(error: unknown, t: TFunction): string {
  if (error instanceof ApiError) {
    const key = `errors.${error.code}`
    const translated = t(key)
    if (translated !== key) return translated
  }
  return t('errors.generic')
}

/**
 * Field errors from a 422 response: {email: "Not a valid email address."}
 * The server writes these in English, so in Japanese a general message is shown.
 */
export function fieldErrors(error: unknown, t: TFunction, lang: string): Record<string, string> {
  if (!(error instanceof ApiError) || error.status !== 422) return {}
  const json = (error.details as { json?: Record<string, string[]> } | undefined)?.json ?? {}
  return Object.fromEntries(
    Object.entries(json).map(([field, messages]) => [
      field,
      lang === 'ja' ? t('form.checkField') : messages[0],
    ]),
  )
}
