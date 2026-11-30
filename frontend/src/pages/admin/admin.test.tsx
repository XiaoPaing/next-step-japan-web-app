import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { AdminEvent, AdminMajor, AdminSchool } from '@/lib/admin'
import type { Meta } from '@/lib/catalog'
import { type Call, makeUser, signedInAs } from '@/test/mockApi'
import { renderApp } from '@/test/render'

const user = userEvent.setup()

const META: Meta = {
  prefectures: [
    { code: 'tokyo', name_en: 'Tokyo', name_ja: '東京都', region: 'kanto' },
    { code: 'osaka', name_en: 'Osaka', name_ja: '大阪府', region: 'kansai' },
  ],
  regions: ['kanto', 'kansai'],
  fields: ['it'],
  school_types: ['university', 'junior_college', 'vocational', 'college'],
  ownerships: ['national', 'public', 'private'],
  exam_types: [],
  provider_types: [],
}

const campus = { id: 7, name_ja: '芝浦キャンパス', name_en: 'Shibaura', prefecture: 'tokyo', city_ja: null, city_en: null }

function school(overrides: Partial<AdminSchool> = {}): AdminSchool {
  return {
    id: 1, slug: 'minato-intl', type: 'university', name_ja: '港国際大学', name_en: 'Minato',
    ownership: 'private', prefecture: 'tokyo', city_ja: '港区', city_en: 'Minato',
    has_english_program: true, has_dormitory: false, description_en: null, description_ja: null,
    website: null, intl_student_page: null, photo_url: null, emblem_url: null, source_url: null,
    status: 'published', last_verified_at: null, updated_at: '2026-11-30T00:00:00Z', pending: {},
    campuses: [campus],
    majors: [{ id: 2, code: 'cs', name_ja: '情報科学科', name_en: 'Computer Science', campus, status: 'published', pending_count: 1 }],
    events: [],
    ...overrides,
  }
}

const SUMMARY = { pending_proposals: 3, draft_schools: 1, draft_scholarships: 0 }
const admin = signedInAs(makeUser({ role: 'admin', display_name: 'Admin Hset' }))

type Routes = Record<string, [number, unknown] | ((c: Call) => [number, unknown])>
function renderAdmin(path: string, api: Routes = {}) {
  return renderApp(path, {
    api: { ...admin, 'GET /meta': [200, META], 'GET /admin/summary': [200, SUMMARY], ...api },
  })
}

beforeEach(() => {
  vi.spyOn(window, 'confirm').mockReturnValue(true)
})

describe('admin layout', () => {
  it('has the sidebar from the design, with badges', async () => {
    await renderAdmin('/admin')

    const nav = await screen.findByRole('navigation', { name: 'Admin menu' })
    expect(await within(nav).findByRole('link', { name: /Review changes\s*3/ })).toHaveAttribute('href', '/admin/review')
    expect(within(nav).getByRole('link', { name: /Schools & majors\s*1/ })).toBeInTheDocument()
    // Later steps are shown but not clickable yet
    expect(within(nav).queryByRole('link', { name: /CSV import/ })).not.toBeInTheDocument()
    expect(within(nav).getByText('CSV import')).toBeInTheDocument()
    expect(within(nav).getByText('Admin Hset')).toBeInTheDocument()
  })
})

describe('school list', () => {
  it('lists schools with status and pending changes, filtered by status', async () => {
    const { api } = await renderAdmin('/admin/schools', {
      'GET /admin/schools': [200, {
        items: [
          { id: 1, slug: 'minato-intl', type: 'university', name_ja: '港国際大学', name_en: 'Minato', prefecture: 'tokyo', status: 'published', majors_count: 3, pending_count: 2, last_verified_at: null, updated_at: '2026-11-30T00:00:00Z' },
          { id: 5, slug: 'yokohama-it', type: 'vocational', name_ja: '横浜ITカレッジ', name_en: null, prefecture: 'tokyo', status: 'draft', majors_count: 1, pending_count: 0, last_verified_at: null, updated_at: '2026-11-30T00:00:00Z' },
        ],
        total: 2, page: 1, per_page: 100,
      }],
    })

    const row = (await screen.findByRole('link', { name: 'Minato' })).closest('tr')!
    expect(row).toHaveTextContent('Published')
    expect(row).toHaveTextContent('2 waiting')
    expect(screen.getByRole('link', { name: '横浜ITカレッジ' }).closest('tr')).toHaveTextContent('Draft')

    await user.click(screen.getByRole('button', { name: 'Draft' }))
    await waitFor(() => {
      const calls = api.calls('GET /admin/schools')
      expect(calls[calls.length - 1].query.get('status')).toBe('draft')
    })
  })
})

describe('new school', () => {
  it('checks required fields, then creates a draft and opens it', async () => {
    const { api, router } = await renderAdmin('/admin/schools/new', {
      'POST /admin/schools': [201, school({ id: 9, slug: 'new-school', status: 'draft' })],
      'GET /admin/schools/9': [200, school({ id: 9, slug: 'new-school', status: 'draft' })],
    })

    await user.click(await screen.findByRole('button', { name: 'Create draft' }))
    expect(screen.getByText('Please fix the marked fields.')).toBeInTheDocument()
    expect(api.calls('POST /admin/schools')).toHaveLength(0)

    await user.type(screen.getByLabelText(/Name \(Japanese\)/), '新しい学校')
    await user.type(screen.getByLabelText(/Code for links/), 'new-school')
    await user.selectOptions(screen.getByLabelText(/School type/), 'vocational')
    await user.selectOptions(screen.getByLabelText(/National \/ public \/ private/), 'private')
    await user.selectOptions(screen.getByLabelText(/^Prefecture/), 'osaka')
    await user.click(screen.getByLabelText('Dormitory'))
    await user.click(screen.getByRole('button', { name: 'Create draft' }))

    await waitFor(() => expect(router.state.location.pathname).toBe('/admin/schools/9'))
    expect(api.calls('POST /admin/schools')[0].body).toMatchObject({
      name_ja: '新しい学校', slug: 'new-school', type: 'vocational', ownership: 'private',
      prefecture: 'osaka', has_dormitory: true, name_en: null, website: null,
    })
  })
})

describe('edit school', () => {
  it('a published school sends only the changed fields to review', async () => {
    const { api } = await renderAdmin('/admin/schools/1', {
      'GET /admin/schools/1': [200, school()],
      'PATCH /admin/schools/1': [200, { applied: false, changed_fields: ['name_en'], change_set_id: 'abc' }],
    })

    const button = await screen.findByRole('button', { name: 'Send changes to review' })
    expect(button).toBeDisabled() // nothing changed yet

    const nameEn = screen.getByLabelText(/Name \(English\)/)
    await user.clear(nameEn)
    await user.type(nameEn, 'Minato International University')
    expect(screen.getByText('1 unsaved change')).toBeInTheDocument()
    await user.click(button)

    expect(await screen.findByText(/Sent 1 change to review/)).toBeInTheDocument()
    expect(api.calls('PATCH /admin/schools/1')[0].body).toEqual({ name_en: 'Minato International University' })
    expect(button).toBeDisabled() // the same change isn't sent twice
  })

  it('a draft says "Save" and is saved directly', async () => {
    await renderAdmin('/admin/schools/1', {
      'GET /admin/schools/1': [200, school({ status: 'draft' })],
      'PATCH /admin/schools/1': [200, { applied: true, changed_fields: ['city_en'], change_set_id: null }],
    })

    await user.type(await screen.findByLabelText(/City \/ ward \(English\)/), '-ku')
    await user.click(screen.getByRole('button', { name: 'Save' }))

    expect(await screen.findByText(/Saved\. \(This is a draft/)).toBeInTheDocument()
  })

  it('shows changes waiting for review under the field', async () => {
    await renderAdmin('/admin/schools/1', {
      'GET /admin/schools/1': [200, school({ pending: { name_en: 'Minato Intl', has_dormitory: true } })],
    })

    expect(await screen.findByText('Minato Intl')).toBeInTheDocument()
    expect(screen.getAllByText('Waiting for review:')).toHaveLength(2)
  })

  it('shows server errors next to the field', async () => {
    await renderAdmin('/admin/schools/1', {
      'GET /admin/schools/1': [200, school()],
      'PATCH /admin/schools/1': [409, { error: { code: 'slug_taken', message: 'x', details: { json: { slug: ['taken'] } } } }],
    })

    const slug = await screen.findByLabelText(/Code for links/)
    await user.clear(slug)
    await user.type(slug, 'other-school')
    await user.click(screen.getByRole('button', { name: 'Send changes to review' }))

    expect(await screen.findByText('Already used by another record.')).toBeInTheDocument()
    expect(slug).toHaveAttribute('aria-invalid', 'true')
  })

  it('the live preview follows the form', async () => {
    await renderAdmin('/admin/schools/1', { 'GET /admin/schools/1': [200, school()] })

    const nameEn = await screen.findByLabelText(/Name \(English\)/)
    await user.clear(nameEn)
    await user.type(nameEn, 'Brand New Name')

    expect(screen.getByRole('article', { hidden: true })).toHaveTextContent('Brand New Name')
  })

  it('adds and removes campuses straight away', async () => {
    const { api } = await renderAdmin('/admin/schools/1', {
      'GET /admin/schools/1': [200, school()],
      'POST /admin/schools/1/campuses': [201, { ...campus, id: 8, name_ja: '白金キャンパス' }],
      'DELETE /admin/campuses/7': [204, null],
    })

    await user.type(await screen.findByLabelText('New campus name (Japanese)'), '白金キャンパス')
    await user.click(screen.getByRole('button', { name: 'Add campus' }))
    await waitFor(() => expect(api.calls('POST /admin/schools/1/campuses')).toHaveLength(1))
    expect(api.calls('POST /admin/schools/1/campuses')[0].body).toEqual({ name_ja: '白金キャンパス', name_en: '' })

    await user.click(screen.getByRole('button', { name: 'Remove Shibaura' }))
    await waitFor(() => expect(api.calls('DELETE /admin/campuses/7')).toHaveLength(1))
  })

  it('lists majors with links to edit them', async () => {
    await renderAdmin('/admin/schools/1', { 'GET /admin/schools/1': [200, school()] })

    const row = (await screen.findByText('Computer Science')).closest('tr')!
    expect(row).toHaveTextContent('1 waiting')
    expect(within(row).getByRole('link', { name: 'Edit' })).toHaveAttribute('href', '/admin/majors/2')
    expect(screen.getByRole('link', { name: 'Add major' })).toHaveAttribute('href', '/admin/majors/new?school=1')
  })
})

describe('major, event and scholarship forms', () => {
  it('a new major uses the school’s campuses and numbers', async () => {
    const { api } = await renderAdmin('/admin/majors/new?school=1', {
      'GET /admin/schools/1': [200, school()],
      'POST /admin/schools/1/majors': [201, { id: 3 }],
      'GET /admin/majors/3': [404, { error: { code: 'not_found', message: 'x' } }],
    })

    await user.type(await screen.findByLabelText(/Name \(Japanese\)/), '法学科')
    await user.type(screen.getByLabelText(/Major code/), 'law')
    await user.selectOptions(screen.getByLabelText(/^Field/), 'law')
    await user.selectOptions(screen.getByLabelText(/^Campus/), 'Shibaura')
    await user.type(screen.getByLabelText(/Tuition \/ year/), '980000')
    await user.click(screen.getByRole('button', { name: 'Create draft' }))

    await waitFor(() => expect(api.calls('POST /admin/schools/1/majors')).toHaveLength(1))
    expect(api.calls('POST /admin/schools/1/majors')[0].body).toMatchObject({
      name_ja: '法学科', code: 'law', field: 'law', campus_id: 7, tuition_yearly: 980000, capacity: null,
    })
  })

  it('event times are shown and sent in Japan time', async () => {
    const event: AdminEvent = {
      id: 4, status: 'published', last_verified_at: null, updated_at: '', pending: {},
      title_ja: 'オープンキャンパス', title_en: null, start_at: '2026-12-12T01:00:00+00:00', end_at: null,
      campus_id: null, place_ja: null, place_en: null, is_online: false, for_international: false,
      reservation_url: null, source_url: null,
      school: { id: 1, slug: 'minato-intl', name_ja: '港国際大学', name_en: 'Minato' }, campuses: [campus],
    }
    const { api } = await renderAdmin('/admin/events/4', {
      'GET /admin/events/4': [200, event],
      'PATCH /admin/events/4': [200, { applied: false, changed_fields: ['start_at'], change_set_id: 'x' }],
    })

    const start = await screen.findByLabelText(/Starts/)
    expect(start).toHaveValue('2026-12-12T10:00') // 01:00 UTC = 10:00 in Japan
    await user.clear(start)
    await user.type(start, '2026-12-12T11:00')
    await user.click(screen.getByRole('button', { name: 'Send changes to review' }))

    await waitFor(() => expect(api.calls('PATCH /admin/events/4')).toHaveLength(1))
    expect(api.calls('PATCH /admin/events/4')[0].body).toEqual({ start_at: '2026-12-12T11:00' })
  })

  it('scholarship: tags become lists, schools are picked from a list', async () => {
    const { api } = await renderAdmin('/admin/scholarships/6', {
      'GET /admin/scholarships/6': [200, {
        id: 6, status: 'published', last_verified_at: null, updated_at: '', pending: {},
        slug: 'sakura', name_ja: 'さくら奨学金', name_en: 'Sakura', provider_ja: '財団', provider_en: null,
        provider_type: 'private_foundation', amount_type: 'monthly', amount: 50000, reduction_rate: null,
        period_ja: null, period_en: null, language_school_ok: false, apply_before_entry: false, can_combine: false,
        jlpt_min_level: null, tags_en: ['Interview'], tags_ja: [], school_ids: [1], description_ja: null,
        description_en: null, application_start: null, application_end: null, url: null, source_url: null,
      }],
      'GET /admin/schools': [200, { items: [
        { id: 1, slug: 'minato-intl', name_ja: '港国際大学', name_en: 'Minato' },
        { id: 2, slug: 'naniwa-tech', name_ja: '浪速工科大学', name_en: 'Naniwa Tech' },
      ], total: 2, page: 1, per_page: 100 }],
      'PATCH /admin/scholarships/6': [200, { applied: false, changed_fields: ['school_ids', 'tags_ja'], change_set_id: 'x' }],
    })

    await user.type(await screen.findByLabelText(/Tags \(Japanese\)/), '面接あり、作文あり')
    await user.click(await screen.findByRole('checkbox', { name: 'Naniwa Tech' }))
    await user.click(screen.getByRole('button', { name: 'Send changes to review' }))

    await waitFor(() => expect(api.calls('PATCH /admin/scholarships/6')).toHaveLength(1))
    expect(api.calls('PATCH /admin/scholarships/6')[0].body).toEqual({
      tags_ja: ['面接あり', '作文あり'],
      school_ids: [1, 2],
    })
  })

  it('a major page lists its admission routes', async () => {
    const major = {
      id: 2, status: 'published', last_verified_at: null, updated_at: '', pending: {},
      code: 'cs', name_ja: '情報科学科', name_en: 'Computer Science', field: 'it', campus_id: 7,
      school: { id: 1, slug: 'minato-intl', name_ja: '港国際大学', name_en: 'Minato' }, campuses: [campus],
      admissions: [{ id: 30, year: 2027, name_ja: '私費外国人留学生入試', name_en: 'International admission', status: 'draft', pending: {}, last_verified_at: null, updated_at: '' }],
    } as unknown as AdminMajor
    await renderAdmin('/admin/majors/2', { 'GET /admin/majors/2': [200, major] })

    const route = await screen.findByText('2027 · International admission')
    expect(within(route.closest('li')!).getByRole('link', { name: 'Edit' })).toHaveAttribute('href', '/admin/admissions/30')
    expect(screen.getByRole('link', { name: /Minato/ })).toHaveAttribute('href', '/admin/schools/1')
  })
})

describe('review changes (read-only until step 1.9)', () => {
  it('lists the waiting changes', async () => {
    await renderAdmin('/admin/review', {
      'GET /admin/proposals': [200, { items: [{
        id: 1, change_set_id: 'abc', target_table: 'majors', target_id: 2, target_label: 'Minato · Computer Science',
        field: 'tuition_yearly', old_value: 1380000, new_value: 1400000, source: 'admin_edit', status: 'pending',
        created_by_name: 'Admin Hset', created_at: '2026-11-30T00:00:00Z',
      }], total: 1, page: 1, per_page: 1 }],
    })

    const row = (await screen.findByText('Minato · Computer Science')).closest('tr')!
    expect(row).toHaveTextContent('Tuition / year')
    expect(row).toHaveTextContent('1380000')
    expect(row).toHaveTextContent('1400000')
    expect(row).toHaveTextContent('Admin Hset')
  })
})
