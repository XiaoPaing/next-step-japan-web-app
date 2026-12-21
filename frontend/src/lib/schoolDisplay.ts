/** Small helpers for showing schools. */
import type { TFunction } from 'i18next'

import type { Language } from '@/i18n'

import type { Meta, ScholarshipSummary } from './catalog'
import { formatNumber, formatYen } from './format'

/** The big letter in a school's square icon, like the design: 大 / 専 / 短. */
export const TYPE_MARK: Record<string, string> = {
  university: '大',
  vocational: '専',
  junior_college: '短',
  college: '学',
}

export function prefectureName(code: string, meta: Meta | undefined, lang: Language): string {
  const pref = meta?.prefectures.find((p) => p.code === code)
  if (!pref) return code
  return lang === 'ja' ? pref.name_ja : pref.name_en
}

/** "¥48,000 / month", "¥200,000 / year", "30% off tuition" */
export function scholarshipAmount(
  s: Pick<ScholarshipSummary, 'amount_type' | 'amount' | 'reduction_rate'>,
  t: TFunction,
  lang: Language,
): string {
  if (s.amount_type === 'tuition_reduction') {
    return s.reduction_rate !== null ? t('scholarship.reduction', { rate: s.reduction_rate }) : ''
  }
  if (s.amount === null) return ''
  return t(`scholarship.amount.${s.amount_type}`, { amount: formatYen(s.amount, lang) })
}

/** upload. or thumb.wikimedia.org/…/5/56/Name.jpg/1280px-Name.jpg -> the photo's page on Commons. */
export function commonsPage(photoUrl: string): string | null {
  const match = /^https:\/\/(?:upload|thumb)\.wikimedia\.org\/wikipedia\/commons\/(?:thumb\/)?[0-9a-f]\/[0-9a-f]{2}\/([^/?]+)/.exec(photoUrl)
  return match ? `https://commons.wikimedia.org/wiki/File:${match[1]}` : null
}

/** Capacity and international quota of a major, as the school publishes them. */
interface MajorNumbers {
  capacity?: number | null
  capacity_whole_faculty?: boolean
  intl_quota?: number | null
  intl_quota_few?: boolean
  intl_quota_whole_faculty?: boolean
}

/** "120", or "720 (whole faculty)" when the school only gives a number for the 学部. Null = unknown. */
export function capacityText(m: MajorNumbers, t: TFunction, lang: Language): string | null {
  if (m.capacity == null) return null
  const value = formatNumber(m.capacity, lang)
  return m.capacity_whole_faculty ? t('major.wholeFaculty', { value }) : value
}

/** "20 seats", "A few (若干名)", plus "(whole faculty)" when it is for the whole 学部. Null = unknown. */
export function quotaText(m: MajorNumbers, t: TFunction): string | null {
  let value: string
  if (m.intl_quota != null) value = t('major.seats', { count: m.intl_quota })
  else if (m.intl_quota_few) value = t('major.fewSeats')
  else return null
  return m.intl_quota_whole_faculty ? t('major.wholeFaculty', { value }) : value
}
