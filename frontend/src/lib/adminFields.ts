/**
 * Admin forms, described as lists of fields. One form component (AdminForm)
 * draws any of them, so adding a field is one line here.
 *
 * Each field's label is "adminField.<name>" in en.json / ja.json, and the labels
 * of coded choices come from the existing translations (schoolType.*, field.*...).
 */

export type FieldType =
  | 'text'
  | 'textarea'
  | 'url'
  | 'number'
  | 'select' // one code
  | 'codes' // several codes (check boxes)
  | 'checkbox'
  | 'date'
  | 'datetime' // Japan time
  | 'jlpt'
  | 'tags' // a list of words, typed as "a, b, c"
  | 'campus' // one of the school's campuses
  | 'schools' // several schools (scholarships)

export interface FieldDef {
  name: string
  type: FieldType
  required?: boolean
  /** For select / codes: the codes, and the i18n prefix of their labels. */
  options?: readonly string[]
  optionLabel?: string
  /** Options come from /meta at runtime (prefectures, school types...). */
  metaOptions?: 'prefectures' | 'school_types' | 'ownerships'
  /** Take half the width (two fields side by side on wide screens). */
  half?: boolean
  hintKey?: string
}

export interface Section {
  titleKey: string
  fields: FieldDef[]
}

const FIELDS = ['it', 'business', 'design', 'japanese', 'engineering', 'law', 'economics', 'humanities', 'science', 'health', 'tourism', 'other'] as const
const DEGREES = ['bachelor', 'associate', 'diploma', 'advanced_diploma'] as const
const EXAM_TYPES = ['eju', 'own_exam', 'interview', 'essay', 'documents'] as const
const EJU_SUBJECTS = ['japanese', 'science', 'japan_and_world', 'math1', 'math2'] as const
const PROVIDER_TYPES = ['government', 'private_foundation', 'local_government', 'school'] as const
const AMOUNT_TYPES = ['monthly', 'yearly', 'one_time', 'tuition_reduction'] as const

export const SCHOOL_SECTIONS: Section[] = [
  {
    titleKey: 'admin.section.schoolCard',
    fields: [
      { name: 'name_ja', type: 'text', required: true, half: true },
      { name: 'name_en', type: 'text', half: true },
      { name: 'slug', type: 'text', required: true, half: true, hintKey: 'admin.hint.slug' },
      { name: 'type', type: 'select', required: true, metaOptions: 'school_types', optionLabel: 'schoolType', half: true },
      { name: 'ownership', type: 'select', required: true, metaOptions: 'ownerships', optionLabel: 'ownership', half: true },
      { name: 'prefecture', type: 'select', required: true, metaOptions: 'prefectures', half: true },
      { name: 'city_ja', type: 'text', half: true },
      { name: 'city_en', type: 'text', half: true },
      { name: 'has_english_program', type: 'checkbox', half: true },
      { name: 'has_dormitory', type: 'checkbox', half: true },
      { name: 'eju_required', type: 'checkbox', hintKey: 'admin.hint.ejuSchool' },
    ],
  },
  {
    titleKey: 'admin.section.detailPage',
    fields: [
      { name: 'description_en', type: 'textarea' },
      { name: 'description_ja', type: 'textarea' },
      { name: 'website', type: 'url', half: true },
      { name: 'intl_student_page', type: 'url', half: true },
      { name: 'photo_url', type: 'url', half: true, hintKey: 'admin.hint.photo' },
      { name: 'emblem_url', type: 'url', half: true, hintKey: 'admin.hint.emblem' },
      { name: 'photo_credit', type: 'text', half: true, hintKey: 'admin.hint.photoCredit' },
      { name: 'source_url', type: 'url', hintKey: 'admin.hint.source' },
    ],
  },
]

export const MAJOR_SECTIONS: Section[] = [
  {
    titleKey: 'admin.section.major',
    fields: [
      { name: 'name_ja', type: 'text', required: true, half: true },
      { name: 'name_en', type: 'text', half: true },
      { name: 'faculty_ja', type: 'text', half: true },
      { name: 'faculty_en', type: 'text', half: true },
      { name: 'code', type: 'text', required: true, half: true, hintKey: 'admin.hint.code' },
      { name: 'campus_id', type: 'campus', half: true },
      { name: 'field', type: 'select', required: true, options: FIELDS, optionLabel: 'field', half: true },
      { name: 'degree', type: 'select', options: DEGREES, optionLabel: 'degree', half: true },
      { name: 'duration_years', type: 'number', half: true },
      { name: 'capacity', type: 'number', half: true },
      { name: 'capacity_whole_faculty', type: 'checkbox', half: true, hintKey: 'admin.hint.wholeFaculty' },
      { name: 'intl_quota', type: 'number', half: true },
      { name: 'intl_quota_whole_faculty', type: 'checkbox', half: true, hintKey: 'admin.hint.wholeFaculty' },
      { name: 'intl_quota_few', type: 'checkbox', hintKey: 'admin.hint.quotaFew' },
      { name: 'tuition_yearly', type: 'number', half: true, hintKey: 'admin.hint.yen' },
      { name: 'entrance_fee', type: 'number', half: true, hintKey: 'admin.hint.yen' },
      { name: 'eju_required', type: 'checkbox', hintKey: 'admin.hint.ejuMajor' },
      { name: 'description_en', type: 'textarea' },
      { name: 'description_ja', type: 'textarea' },
      { name: 'source_url', type: 'url', hintKey: 'admin.hint.source' },
    ],
  },
]

export const ADMISSION_SECTIONS: Section[] = [
  {
    titleKey: 'admin.section.admission',
    fields: [
      { name: 'year', type: 'number', required: true, half: true },
      { name: 'jlpt_min_level', type: 'jlpt', half: true },
      { name: 'name_ja', type: 'text', half: true },
      { name: 'name_en', type: 'text', half: true },
      { name: 'exam_types', type: 'codes', options: EXAM_TYPES, optionLabel: 'examType' },
      { name: 'eju_required', type: 'checkbox' },
      { name: 'eju_subjects', type: 'codes', options: EJU_SUBJECTS, optionLabel: 'ejuSubject' },
      { name: 'application_start', type: 'date', half: true },
      { name: 'application_end', type: 'date', half: true },
      { name: 'exam_date', type: 'date', half: true },
      { name: 'result_date', type: 'date', half: true },
      { name: 'source_url', type: 'url', hintKey: 'admin.hint.source' },
    ],
  },
]

export const EVENT_SECTIONS: Section[] = [
  {
    titleKey: 'admin.section.event',
    fields: [
      { name: 'title_ja', type: 'text', required: true, half: true },
      { name: 'title_en', type: 'text', half: true },
      { name: 'start_at', type: 'datetime', required: true, half: true, hintKey: 'admin.hint.japanTime' },
      { name: 'end_at', type: 'datetime', half: true },
      { name: 'campus_id', type: 'campus', half: true },
      { name: 'is_online', type: 'checkbox', half: true },
      { name: 'place_ja', type: 'text', half: true },
      { name: 'place_en', type: 'text', half: true },
      { name: 'for_international', type: 'checkbox' },
      { name: 'reservation_url', type: 'url' },
      { name: 'source_url', type: 'url', hintKey: 'admin.hint.source' },
    ],
  },
]

export const SCHOLARSHIP_SECTIONS: Section[] = [
  {
    titleKey: 'admin.section.scholarship',
    fields: [
      { name: 'name_ja', type: 'text', required: true, half: true },
      { name: 'name_en', type: 'text', half: true },
      { name: 'provider_ja', type: 'text', required: true, half: true },
      { name: 'provider_en', type: 'text', half: true },
      { name: 'slug', type: 'text', required: true, half: true, hintKey: 'admin.hint.slug' },
      { name: 'provider_type', type: 'select', required: true, options: PROVIDER_TYPES, optionLabel: 'providerType', half: true },
      { name: 'amount_type', type: 'select', required: true, options: AMOUNT_TYPES, optionLabel: 'amountType', half: true },
      { name: 'amount', type: 'number', half: true, hintKey: 'admin.hint.yen' },
      { name: 'reduction_rate', type: 'number', half: true, hintKey: 'admin.hint.percent' },
      { name: 'jlpt_min_level', type: 'jlpt', half: true },
      { name: 'period_ja', type: 'text', half: true },
      { name: 'period_en', type: 'text', half: true },
      { name: 'application_start', type: 'date', half: true },
      { name: 'application_end', type: 'date', half: true },
    ],
  },
  {
    titleKey: 'admin.section.eligibility',
    fields: [
      { name: 'language_school_ok', type: 'checkbox', half: true },
      { name: 'apply_before_entry', type: 'checkbox', half: true },
      { name: 'can_combine', type: 'checkbox', half: true },
      { name: 'tags_en', type: 'tags', half: true, hintKey: 'admin.hint.tags' },
      { name: 'tags_ja', type: 'tags', half: true, hintKey: 'admin.hint.tags' },
      { name: 'school_ids', type: 'schools' },
      { name: 'description_en', type: 'textarea' },
      { name: 'description_ja', type: 'textarea' },
      { name: 'url', type: 'url', half: true },
      { name: 'source_url', type: 'url', half: true, hintKey: 'admin.hint.source' },
    ],
  },
]

// ---------- Form values <-> API values ----------

/** What a form keeps: text for inputs, true/false for check boxes, lists for codes. */
export type FormValue = string | boolean | string[]
export type FormValues = Record<string, FormValue>

const pad = (n: number) => String(n).padStart(2, '0')

/** "2026-12-12T01:00:00+00:00" -> "2026-12-12T10:00" (Japan time, for <input type=datetime-local>) */
export function isoToJapanInput(iso: string): string {
  const d = new Date(new Date(iso).getTime() + 9 * 3600_000) // Japan is always UTC+9
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`
}

function fieldsOf(sections: Section[]): FieldDef[] {
  return sections.flatMap((s) => s.fields)
}

/** One API value -> its form value. */
export function toFormValue(field: FieldDef, value: unknown): FormValue {
  switch (field.type) {
    case 'checkbox':
      return Boolean(value)
    case 'codes':
      return Array.isArray(value) ? value.map(String) : []
    case 'schools':
      return Array.isArray(value) ? value.map(String) : []
    case 'tags':
      return Array.isArray(value) ? value.join(', ') : ''
    case 'datetime':
      return typeof value === 'string' && value ? isoToJapanInput(value) : ''
    default:
      return value === null || value === undefined ? '' : String(value)
  }
}

export function toFormValues(sections: Section[], record: Record<string, unknown> | null): FormValues {
  return Object.fromEntries(fieldsOf(sections).map((f) => [f.name, toFormValue(f, record?.[f.name])]))
}

/** One form value -> what the API expects. */
function toApiValue(field: FieldDef, value: FormValue): unknown {
  switch (field.type) {
    case 'checkbox':
      return Boolean(value)
    case 'codes':
      return value
    case 'schools':
      return (value as string[]).map(Number)
    case 'tags':
      return String(value)
        .split(/[,;、]/)
        .map((tag) => tag.trim())
        .filter(Boolean)
    case 'number':
    case 'campus':
      return value === '' ? null : Number(value)
    default:
      return value === '' ? null : value
  }
}

/** Form -> request body. With `only`, just those fields (an edit sends only changes). */
export function toApiValues(sections: Section[], values: FormValues, only?: string[]): Record<string, unknown> {
  return Object.fromEntries(
    fieldsOf(sections)
      .filter((f) => !only || only.includes(f.name))
      .map((f) => [f.name, toApiValue(f, values[f.name])]),
  )
}

/** Names of the fields that differ between two form states. */
export function changedFields(sections: Section[], before: FormValues, after: FormValues): string[] {
  return fieldsOf(sections)
    .map((f) => f.name)
    .filter((name) => JSON.stringify(before[name]) !== JSON.stringify(after[name]))
}

/** Required fields that are empty: { name_ja: true } */
export function missingRequired(sections: Section[], values: FormValues): string[] {
  return fieldsOf(sections)
    .filter((f) => f.required)
    .filter((f) => {
      const v = values[f.name]
      return v === '' || (Array.isArray(v) && v.length === 0)
    })
    .map((f) => f.name)
}
