import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import i18n from 'i18next'
import { describe, expect, it } from 'vitest'

import type { MajorDetail, SchoolDetail } from '@/lib/catalog'
import { renderApp } from '@/test/render'

const user = userEvent.setup()

const campus = { id: 1, name_ja: '芝浦キャンパス', name_en: 'Shibaura', prefecture: 'tokyo', city_ja: '港区', city_en: 'Minato' }

const majorBase = {
  faculty_ja: '情報科学部', faculty_en: 'Faculty of Informatics', field: 'it', degree: 'bachelor',
  duration_years: 4, capacity: 120, intl_quota: 20, tuition_yearly: 1_380_000, entrance_fee: 250_000,
  campus, last_verified_at: null, source_url: null,
}

const SCHOOL: SchoolDetail = {
  id: 1, slug: 'minato-intl', type: 'university', name_ja: '港国際大学',
  name_en: 'Minato International University', ownership: 'private', prefecture: 'tokyo',
  city_ja: '港区', city_en: 'Minato', has_english_program: true, has_dormitory: true,
  emblem_url: null, majors_count: 2, tuition_min: 1_150_000, next_deadline: '2027-01-09',
  next_open_campus: '2026-12-12T01:00:00Z', jlpt_easiest: 'N2', eju_required: true,
  last_verified_at: '2026-11-30T00:00:00Z', source_url: 'https://example.com/sample/minato',
  website: 'https://example.com/minato', intl_student_page: 'https://example.com/minato/intl',
  description_ja: '東京都心の大学。', description_en: 'English-taught business and IT programs.',
  photo_url: null,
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

function majorDetail(id: number, name: string, overrides: Partial<MajorDetail> = {}): MajorDetail {
  const summary = SCHOOL.majors.find((m) => m.id === id)!
  return {
    ...summary,
    name_en: name,
    description_ja: null,
    description_en: null,
    school: { id: 1, slug: 'minato-intl', type: 'university', name_ja: '港国際大学', name_en: 'Minato International University', prefecture: 'tokyo' },
    admissions: [
      {
        id: 100 + id, year: 2027, name_ja: '私費外国人留学生入試', name_en: 'International student admission',
        exam_types: ['eju', 'documents', 'interview'], eju_required: true,
        eju_subjects: ['Japanese as a Foreign Language', 'Mathematics Course 1'], jlpt_min_level: 'N2',
        application_start: '2026-12-10', application_end: '2027-01-09', exam_date: '2027-01-29',
        result_date: '2027-02-13', last_verified_at: null, source_url: null,
      },
    ],
    ...overrides,
  }
}

const API = {
  'GET /meta': [200, { prefectures: [{ code: 'tokyo', name_en: 'Tokyo', name_ja: '東京都', region: 'kanto' }], regions: [], fields: [], school_types: [], ownerships: [], exam_types: [], provider_types: [] }],
  'GET /schools/minato-intl': [200, SCHOOL],
  'GET /majors/10': [200, majorDetail(10, 'International Business')],
  'GET /majors/11': [200, majorDetail(11, 'Computer Science', { tuition_yearly: 1_380_000 })],
} as Record<string, [number, unknown]>

describe('School page', () => {
  it('shows the header like the design', async () => {
    await renderApp('/schools/minato-intl', { api: API })

    const heading = await screen.findByRole('heading', { level: 1 })
    expect(heading).toHaveTextContent('港国際大学')
    expect(heading).toHaveTextContent('Minato International University')
    expect(await screen.findByText('Minato, Tokyo / Private')).toBeInTheDocument() // name from /meta
    expect(screen.getByText('English-taught business and IT programs.')).toBeInTheDocument()
    expect(screen.getByText('Shibaura')).toBeInTheDocument()
    expect(screen.getByText('Shirokane')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Official site/ })).toHaveAttribute('href', 'https://example.com/minato')
    // Breadcrumb back to the search, filtered by the prefecture
    const crumbs = screen.getByRole('navigation', { name: 'Breadcrumb' })
    expect(await within(crumbs).findByRole('link', { name: 'Tokyo' })).toHaveAttribute(
      'href',
      '/schools?prefecture=tokyo',
    )
    expect(document.title).toBe('Minato International University | NxtStep')
  })

  it('shows the first major in detail', async () => {
    await renderApp('/schools/minato-intl', { api: API })

    const panel = await screen.findByRole('region', { name: 'International Business' })
    expect(panel).toHaveTextContent('Faculty of Informatics · Bachelor’s degree · 4 years · Admission year 2027')
    expect(panel).toHaveTextContent('120')
    expect(panel).toHaveTextContent('20 seats')
    expect(panel).toHaveTextContent('¥1,380,000')
    expect(panel).toHaveTextContent('¥250,000')
    for (const type of ['EJU', 'Document screening', 'Interview']) {
      expect(within(panel).getByText(type)).toBeInTheDocument()
    }
    const row = (label: string) => within(panel).getByRole('rowheader', { name: label }).closest('tr')!
    expect(row('EJU subjects')).toHaveTextContent('Japanese as a Foreign Language, Mathematics Course 1')
    expect(row('JLPT required')).toHaveTextContent('N2 or above')
    expect(row('Application period')).toHaveTextContent('Dec 10, 2026 – Jan 9, 2027')
    expect(row('Result date')).toHaveTextContent('Feb 13, 2027')
  })

  it('switches majors with the chips, and remembers it in the URL', async () => {
    const { router } = await renderApp('/schools/minato-intl', { api: API })
    await screen.findByRole('region', { name: 'International Business' })

    await user.click(screen.getByRole('button', { name: 'Computer Science' }))

    expect(await screen.findByRole('region', { name: 'Computer Science' })).toBeInTheDocument()
    expect(router.state.location.search).toBe('?major=11')
    expect(screen.getByRole('button', { name: 'Computer Science' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('opens the major from the URL', async () => {
    await renderApp('/schools/minato-intl?major=11', { api: API })

    expect(await screen.findByRole('region', { name: 'Computer Science' })).toBeInTheDocument()
  })

  it('shows the next open campus with a Google Calendar link', async () => {
    await renderApp('/schools/minato-intl', { api: API })

    const card = await screen.findByRole('region', { name: 'Next open campus' })
    expect(card).toHaveTextContent('Open Campus for international students')
    expect(card).toHaveTextContent('DEC')
    expect(card).toHaveTextContent('12')
    expect(card).toHaveTextContent('Sat · 10:00–15:00 · Shibaura campus') // Japan time
    const google = within(card).getByRole('link', { name: 'Add to Google Calendar' })
    const url = new URL(google.getAttribute('href')!)
    expect(url.hostname).toBe('calendar.google.com')
    expect(url.searchParams.get('dates')).toBe('20261212T010000Z/20261212T060000Z')
    expect(url.searchParams.get('text')).toContain('Open Campus for international students')
    expect(within(card).getByRole('link', { name: /Reserve/ })).toHaveAttribute('href', 'https://example.com/minato/oc')
  })

  it('lists scholarships for this school', async () => {
    await renderApp('/schools/minato-intl', { api: API })

    const card = await screen.findByRole('region', { name: 'Scholarships here' })
    expect(card).toHaveTextContent('Minato Tuition Reduction')
    expect(card).toHaveTextContent('30% off tuition · 1 year')
    expect(within(card).getByRole('link', { name: 'See all' })).toHaveAttribute('href', '/scholarships?school=1')
  })

  it('works in Japanese', async () => {
    await i18n.changeLanguage('ja')
    await renderApp('/schools/minato-intl', { api: API })

    const panel = await screen.findByRole('region', { name: '国際経営学科' })
    expect(panel).toHaveTextContent('情報科学部 · 学士 · 4年制 · 2027年度入学')
    expect(panel).toHaveTextContent('N2以上')
    expect(within(panel).getByText('書類選考')).toBeInTheDocument()
    expect(await screen.findByText('港区, 東京都 / 私立')).toBeInTheDocument()
  })

  it('says when a major has no admission details yet', async () => {
    await renderApp('/schools/minato-intl', {
      api: { ...API, 'GET /majors/10': [200, majorDetail(10, 'International Business', { admissions: [] })] },
    })

    expect(await screen.findByText(/haven’t been entered yet/)).toBeInTheDocument()
  })

  it('shows "not found" for an unknown or draft school', async () => {
    await renderApp('/schools/yokohama-it', {
      api: { 'GET /schools/yokohama-it': [404, { error: { code: 'not_found', message: 'School not found.' } }] },
    })

    expect(await screen.findByRole('heading', { name: 'School not found' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to school search' })).toHaveAttribute('href', '/schools')
  })

  it('the search card links here', async () => {
    const { router } = await renderApp('/schools', {
      api: { ...API, 'GET /schools': [200, { items: [SCHOOL], total: 1, page: 1, per_page: 20 }] },
    })

    await user.click(await screen.findByRole('link', { name: 'Minato International University' }))

    await waitFor(() => expect(router.state.location.pathname).toBe('/schools/minato-intl'))
    expect(await screen.findByRole('region', { name: 'International Business' })).toBeInTheDocument()
  })
})
