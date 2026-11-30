/**
 * Showing a stored field value in a readable way: codes translated, yes/no,
 * school and campus names, Japan-time dates. Used by "Waiting for review" notes
 * and the Review changes page.
 */
import type { TFunction } from 'i18next'

import type { CampusRow, SchoolListRow } from '@/lib/admin'
import {
  ADMISSION_SECTIONS,
  EVENT_SECTIONS,
  type FieldDef,
  isoToJapanInput,
  MAJOR_SECTIONS,
  SCHOLARSHIP_SECTIONS,
  SCHOOL_SECTIONS,
  type Section,
} from '@/lib/adminFields'
import { pickText } from '@/lib/format'

/** Which form describes each table (proposals name the table). */
export const SECTIONS_BY_TABLE: Record<string, Section[]> = {
  schools: SCHOOL_SECTIONS,
  majors: MAJOR_SECTIONS,
  admissions: ADMISSION_SECTIONS,
  open_campus_events: EVENT_SECTIONS,
  scholarships: SCHOLARSHIP_SECTIONS,
}

/** Admin page of a record, from a proposal's table + id. */
export function recordLink(table: string, id: number): string {
  const kind = table === 'open_campus_events' ? 'events' : table
  return `/admin/${kind}/${id}`
}

export function findField(table: string, name: string): FieldDef | undefined {
  return SECTIONS_BY_TABLE[table]?.flatMap((s) => s.fields).find((f) => f.name === name)
}

interface Context {
  campuses?: CampusRow[]
  schools?: SchoolListRow[]
}

export function displayValue(
  field: FieldDef | undefined,
  name: string,
  value: unknown,
  t: TFunction,
  lang: 'en' | 'ja',
  context: Context = {},
): string {
  if (value === null || value === undefined || value === '' || (Array.isArray(value) && value.length === 0)) {
    return t('admin.empty')
  }
  if (name === 'status') return t(`admin.status.${String(value)}`)
  if (typeof value === 'boolean') return value ? t('common.yes') : t('common.no')

  const label = (code: string) => (field?.optionLabel ? t(`${field.optionLabel}.${code}`) : code)
  switch (field?.type) {
    case 'schools':
      return (value as number[])
        .map((id) => context.schools?.find((s) => s.id === id))
        .map((s, i) => (s ? pickText(s.name_ja, s.name_en, lang).text : `#${(value as number[])[i]}`))
        .join(', ')
    case 'campus': {
      const campus = context.campuses?.find((c) => c.id === value)
      return campus ? pickText(campus.name_ja, campus.name_en, lang).text : `#${String(value)}`
    }
    case 'datetime':
      return `${isoToJapanInput(String(value)).replace('T', ' ')} (JST)`
    case 'select':
      return label(String(value))
    case 'codes':
      return (value as string[]).map(label).join(', ')
    case 'number':
      return new Intl.NumberFormat(lang === 'ja' ? 'ja-JP' : 'en-US').format(Number(value))
    default:
      return Array.isArray(value) ? value.join(', ') : String(value)
  }
}
