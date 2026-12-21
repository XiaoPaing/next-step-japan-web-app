/** Test data for the school page tests (school, majors, API answers). */
import type { MajorDetail, SchoolDetail } from '@/lib/catalog'

export const campus = { id: 1, name_ja: '芝浦キャンパス', name_en: 'Shibaura', prefecture: 'tokyo', city_ja: '港区', city_en: 'Minato' }

export const majorBase = {
  faculty_ja: '情報科学部', faculty_en: 'Faculty of Informatics', field: 'it', degree: 'bachelor',
  duration_years: 4, capacity: 120, capacity_whole_faculty: false, intl_quota: 20, intl_quota_few: false, intl_quota_whole_faculty: false, tuition_yearly: 1_380_000, entrance_fee: 250_000,
  campus, last_verified_at: null, source_url: null,
}

export const SCHOOL: SchoolDetail = {
  id: 1, slug: 'minato-intl', type: 'university', name_ja: '港国際大学',
  name_en: 'Minato International University', ownership: 'private', prefecture: 'tokyo',
  city_ja: '港区', city_en: 'Minato', has_english_program: true, has_dormitory: true,
  emblem_url: null, majors_count: 2, tuition_min: 1_150_000, next_deadline: '2027-01-09',
  next_open_campus: '2026-12-12T01:00:00Z', jlpt_easiest: 'N2', eju_required: true,
  last_verified_at: '2026-11-30T00:00:00Z', source_url: 'https://example.com/sample/minato',
  website: 'https://example.com/minato', intl_student_page: 'https://example.com/minato/intl',
  description_ja: '東京都心の大学。', description_en: 'English-taught business and IT programs.',
  photo_url: null,
  photo_credit: null,
  campuses: [campus, { ...campus, id: 2, name_ja: '白金キャンパス', name_en: 'Shirokane' }],
  majors: [
    { ...majorBase, id: 10, code: 'intl-business', name_ja: '国際経営学科', name_en: 'International Business' },
    { ...majorBase, id: 11, code: 'computer-science', name_ja: '情報科学科', name_en: 'Computer Science' },
  ],
  upcoming_events: [
    {
      id: 5, title_ja: '留学生向けオープンキャンパス', title_en: 'Open Campus for international students',
      start_at: '2026-12-12T01:00:00Z', end_at: '2026-12-12T06:00:00Z', place_ja: '芝浦キャンパス',
      place_en: 'Shibaura campus', is_online: false, for_international: true,
      reservation_url: 'https://example.com/minato/oc', last_verified_at: null, source_url: null,
    },
  ],
  scholarships: [
    {
      id: 3, slug: 'minato-tuition-reduction', name_ja: '港国際大学 授業料減免',
      name_en: 'Minato Tuition Reduction', provider_type: 'school', amount_type: 'tuition_reduction',
      amount: null, reduction_rate: 30, period_ja: '1年間', period_en: '1 year', application_end: null,
    },
  ],
}

export function majorDetail(id: number, name: string, overrides: Partial<MajorDetail> = {}): MajorDetail {
  const summary = SCHOOL.majors.find((m) => m.id === id)!
  return {
    ...summary,
    name_en: name,
    eju_required: false,
    description_ja: null,
    description_en: null,
    school: { id: 1, slug: 'minato-intl', type: 'university', name_ja: '港国際大学', name_en: 'Minato International University', prefecture: 'tokyo' },
    admissions: [
      {
        id: 100 + id, year: 2027, name_ja: '私費外国人留学生入試', name_en: 'International student admission',
        exam_types: ['eju', 'documents', 'interview'], eju_required: true,
        eju_subjects: ['japanese', 'math1'], jlpt_min_level: 'N2',
        application_start: '2026-12-10', application_end: '2027-01-09', exam_date: '2027-01-29',
        result_date: '2027-02-13', last_verified_at: null, source_url: null,
      },
    ],
    ...overrides,
  }
}

export const API = {
  'GET /meta': [200, { prefectures: [{ code: 'tokyo', name_en: 'Tokyo', name_ja: '東京都', region: 'kanto' }], regions: [], fields: [], school_types: [], ownerships: [], exam_types: [], provider_types: [] }],
  'GET /schools/minato-intl': [200, SCHOOL],
  'GET /majors/10': [200, majorDetail(10, 'International Business')],
  'GET /majors/11': [200, majorDetail(11, 'Computer Science', { tuition_yearly: 1_380_000 })],
} as Record<string, [number, unknown]>
