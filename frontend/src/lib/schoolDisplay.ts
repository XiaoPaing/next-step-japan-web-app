/** Small helpers for showing schools. */
import type { TFunction } from 'i18next'

import type { Language } from '@/i18n'

import type { Meta, ScholarshipSummary } from './catalog'
import { formatYen } from './format'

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
