/** Small helpers for showing schools. */
import type { Language } from '@/i18n'

import type { Meta } from './catalog'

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
