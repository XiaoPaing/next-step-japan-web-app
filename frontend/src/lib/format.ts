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

/** Same as pickText, for lists (e.g. tags): Japanese list in Japanese, else English. */
export function pickList(ja: string[], en: string[], lang: Language): string[] {
  if (lang === 'ja') return ja.length > 0 ? ja : en
  return en.length > 0 ? en : ja
}

/** 1,200 / 1,200 – numbers in the site's language (not the browser's). */
export function formatNumber(value: number, lang: Language): string {
  return new Intl.NumberFormat(lang === 'ja' ? 'ja-JP' : 'en-US').format(value)
}

/** "Sat · 10:00–15:00" / "土 · 10:00〜15:00" in Japan time. */
export function formatEventTime(start: string, end: string | null, lang: Language): string {
  const locale = lang === 'ja' ? 'ja-JP' : 'en-US'
  const weekday = new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'Asia/Tokyo' })
  const time = new Intl.DateTimeFormat(locale, {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'Asia/Tokyo',
  })
  const from = time.format(new Date(start))
  const range = end ? `${from}${lang === 'ja' ? '〜' : '–'}${time.format(new Date(end))}` : from
  return `${weekday.format(new Date(start))} · ${range}`
}

/** The "DEC / 12" date box on event cards. */
export function eventDateParts(start: string, lang: Language): { month: string; day: string } {
  const locale = lang === 'ja' ? 'ja-JP' : 'en-US'
  const date = new Date(start)
  return {
    month: new Intl.DateTimeFormat(locale, { month: 'short', timeZone: 'Asia/Tokyo' })
      .format(date)
      .toUpperCase(),
    day: new Intl.DateTimeFormat('en-US', { day: 'numeric', timeZone: 'Asia/Tokyo' }).format(date),
  }
}

/** "2026-12-12T01:00:00Z" or "2026-12-12" -> "2026-12-12" in Japan time. */
export function japanDay(value: string): string {
  if (value.length === 10) return value
  return new Date(new Date(value).getTime() + 9 * 3600_000).toISOString().slice(0, 10)
}
