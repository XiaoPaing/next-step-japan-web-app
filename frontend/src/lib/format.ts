/** Formatting numbers, money and dates for the current language. */
import type { Language } from '@/i18n'

export function formatYen(amount: number, lang: Language): string {
  return new Intl.NumberFormat(lang === 'ja' ? 'ja-JP' : 'en-US', {
    style: 'currency',
    currency: 'JPY',
    maximumFractionDigits: 0,
  }).format(amount)
}

/** "Dec 12, 2026" / "2026年12月12日". Dates are shown in Japan time. */
export function formatDate(value: string, lang: Language): string {
  // A plain date ("2026-12-12") has no time zone; treat it as that day in Japan.
  const date = value.length === 10 ? new Date(`${value}T00:00:00+09:00`) : new Date(value)
  return new Intl.DateTimeFormat(lang === 'ja' ? 'ja-JP' : 'en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'Asia/Tokyo',
  }).format(date)
}

/** Days from now until a date (negative = in the past). */
export function daysUntil(value: string, now = new Date()): number {
  const date = value.length === 10 ? new Date(`${value}T00:00:00+09:00`) : new Date(value)
  return Math.ceil((date.getTime() - now.getTime()) / 86_400_000)
}

/**
 * Pick the text for the current language from a _ja / _en pair (HLD §10).
 * If English is missing, show Japanese and tell the caller (for the "JA only" label).
 */
export function pickText(
  ja: string | null | undefined,
  en: string | null | undefined,
  lang: Language,
): { text: string; jaOnly: boolean } {
  if (lang === 'en' && en) return { text: en, jaOnly: false }
  if (lang === 'en') return { text: ja ?? '', jaOnly: Boolean(ja) }
  return { text: ja || en || '', jaOnly: false }
}
