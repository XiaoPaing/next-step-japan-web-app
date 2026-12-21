import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { AdminSchool, ProposalRow } from '@/lib/admin'
import { type Call, makeUser, signedInAs } from '@/test/mockApi'
import { renderApp } from '@/test/render'

const user = userEvent.setup()
const admin = signedInAs(makeUser({ role: 'admin', display_name: 'Admin Hset' }))

function proposal(overrides: Partial<ProposalRow> = {}): ProposalRow {
  return {
    id: 1, change_set_id: 'set-1', target_table: 'majors', target_id: 2,
    target_label: 'Minato · Computer Science', field: 'tuition_yearly', old_value: 1380000,
    new_value: 1400000, current_value: 1380000, source: 'admin_edit', evidence_url: null, evidence_quote: null, status: 'pending',
    created_by_name: 'Admin Hset', created_at: '2026-11-30T00:00:00Z', reviewed_at: null,
    ...overrides,
  }
}

type Routes = Record<string, [number, unknown] | ((c: Call) => [number, unknown])>
const page = (items: ProposalRow[]) => [200, { items, total: items.length, page: 1, per_page: 50 }] as [number, unknown]

function renderReview(items: ProposalRow[], extra: Routes = {}) {
  return renderApp('/admin/review', {
    api: {
      ...admin,
      'GET /admin/summary': [200, { pending_proposals: items.length, draft_schools: 0, draft_scholarships: 0 }],
      'GET /admin/schools': [200, { items: [], total: 0, page: 1, per_page: 100 }],
      'GET /admin/proposals': page(items),
      'POST /admin/proposals/1/approve': [204, null],
      'POST /admin/proposals/1/reject': [204, null],
      'POST /admin/proposals/approve': [204, null],
      'POST /admin/proposals/reject': [204, null],
      ...extra,
    },
  })
}

beforeEach(() => {
  vi.spyOn(window, 'confirm').mockReturnValue(true)
})

describe('Review changes', () => {
  it('shows each save as a card: record link, before, after, who', async () => {
    await renderReview([proposal()])

    const card = await screen.findByRole('region', { name: 'Minato · Computer Science' })
    expect(within(card).getByRole('link', { name: /Minato · Computer Science/ })).toHaveAttribute('href', '/admin/majors/2')
    const row = within(card).getByText('Tuition / year').closest('tr')!
    expect(row).toHaveTextContent('1,380,000')
    expect(row).toHaveTextContent('1,400,000')
    expect(card).toHaveTextContent('Admin Hset')
  })

  it('links to the official page to check, and says the change was found automatically', async () => {
    await renderReview([
      proposal({ source: 'crawler', evidence_url: 'https://minato.example.ac.jp/fees', evidence_quote: '授業料 1,400,000円' }),
    ])

    const card = await screen.findByRole('region', { name: 'Minato · Computer Science' })
    const check = within(card).getByRole('link', { name: /Check on the official page/ })
    expect(check).toHaveAttribute('href', 'https://minato.example.ac.jp/fees')
    expect(check).toHaveAttribute('target', '_blank')
    expect(card).toHaveTextContent('Found automatically')
    expect(card).toHaveTextContent('On the page: 授業料 1,400,000円')
  })

  it('approves one change', async () => {
    const { api } = await renderReview([proposal()])

    await user.click(await screen.findByRole('button', { name: 'Approve Tuition / year' }))

    await waitFor(() => expect(api.calls('POST /admin/proposals/1/approve')).toHaveLength(1))
    expect(api.calls('POST /admin/proposals/1/approve')[0].body).toEqual({})
  })

  it('rejects one change', async () => {
    const { api } = await renderReview([proposal()])

    await user.click(await screen.findByRole('button', { name: 'Reject Tuition / year' }))

    await waitFor(() => expect(api.calls('POST /admin/proposals/1/reject')).toHaveLength(1))
  })

  it('corrects a value, then approves it', async () => {
    const { api } = await renderReview([proposal()])

    await user.click(await screen.findByRole('button', { name: 'Correct Tuition / year before approving' }))
    const input = screen.getByLabelText('Corrected value for Tuition / year')
    await user.clear(input)
    await user.type(input, '1390000')
    await user.click(screen.getByRole('button', { name: 'Approve with this value' }))

    await waitFor(() => expect(api.calls('POST /admin/proposals/1/approve')).toHaveLength(1))
    expect(api.calls('POST /admin/proposals/1/approve')[0].body).toEqual({ new_value: 1390000 })
  })

  it('approves a whole save at once', async () => {
    const { api } = await renderReview([
      proposal(),
      proposal({ id: 2, field: 'capacity', old_value: 120, new_value: 130, current_value: 120 }),
    ])

    await user.click(await screen.findByRole('button', { name: 'Approve all 2' }))

    await waitFor(() => expect(api.calls('POST /admin/proposals/approve')).toHaveLength(1))
    expect(api.calls('POST /admin/proposals/approve')[0].body).toEqual({ ids: [1, 2] })
  })

  it('approves all CSV import changes on the page at once, but not changes found automatically', async () => {
    const { api } = await renderReview([
      proposal({ source: 'csv' }),
      proposal({ id: 2, change_set_id: 'set-2', source: 'csv' }),
      proposal({ id: 3, change_set_id: 'set-3', source: 'crawler' }),
    ])

    await user.click(await screen.findByRole('button', { name: 'Approve all CSV import changes shown (2)' }))

    expect(window.confirm).toHaveBeenCalled()
    await waitFor(() => expect(api.calls('POST /admin/proposals/approve')).toHaveLength(1))
    expect(api.calls('POST /admin/proposals/approve')[0].body).toEqual({ ids: [1, 2] })
  })

  it('warns when the live value changed after the proposal', async () => {
    await renderReview([proposal({ current_value: 1350000 })])

    expect(await screen.findByText('Changed since this proposal: now 1,350,000')).toBeInTheDocument()
  })

  it('shows publishing as a status change, with codes translated', async () => {
    await renderReview([
      proposal({ id: 3, target_table: 'schools', target_id: 5, target_label: 'Yokohama IT', field: 'status', old_value: 'draft', new_value: 'published', current_value: 'draft' }),
      proposal({ id: 4, target_table: 'schools', target_id: 5, target_label: 'Yokohama IT', field: 'type', old_value: 'college', new_value: 'vocational', current_value: 'college' }),
    ].map((p) => ({ ...p, change_set_id: 'set-2' })))

    const status = (await screen.findByText('Visible to students')).closest('tr')!
    expect(status).toHaveTextContent('Draft')
    expect(status).toHaveTextContent('Published')
    expect(screen.getByText('School type').closest('tr')).toHaveTextContent('Vocational (専門学校)')
  })

  it('history tabs are read-only', async () => {
    const { api } = await renderReview([proposal()])
    await screen.findByRole('region', { name: 'Minato · Computer Science' })

    await user.click(screen.getByRole('button', { name: 'Approved' }))

    await waitFor(() => expect(api.calls('GET /admin/proposals').some((c) => c.query.get('status') === 'approved')).toBe(true))
    expect(screen.queryByRole('button', { name: /^Approve / })).not.toBeInTheDocument()
  })

  it('shows the server’s reason when approving fails', async () => {
    await renderReview([proposal()], {
      'POST /admin/proposals/1/approve': [409, { error: { code: 'already_reviewed', message: 'x' } }],
    })

    await user.click(await screen.findByRole('button', { name: 'Approve Tuition / year' }))

    expect(await screen.findByRole('alert')).toBeInTheDocument()
  })
})

// ---------- Publish / unpublish / mark as checked ----------

function school(overrides: Partial<AdminSchool> = {}): AdminSchool {
  return {
    id: 1, slug: 'minato-intl', type: 'university', name_ja: '港国際大学', name_en: 'Minato', ownership: 'private',
    prefecture: 'tokyo', city_ja: null, city_en: null, has_english_program: false, has_dormitory: false,
    description_en: null, description_ja: null, website: null, intl_student_page: null, photo_url: null,
    emblem_url: null, source_url: null, status: 'draft', last_verified_at: null, updated_at: '', pending: {},
    campuses: [], majors: [], events: [], ...overrides,
  }
}

function renderSchool(record: AdminSchool) {
  return renderApp('/admin/schools/1', {
    api: {
      ...admin,
      'GET /meta': [200, { prefectures: [], regions: [], fields: [], school_types: [], ownerships: [], exam_types: [], provider_types: [] }],
      'GET /admin/summary': [200, { pending_proposals: 0, draft_schools: 0, draft_scholarships: 0 }],
      'GET /admin/schools/1': [200, record],
      'POST /admin/schools/1/publish': [200, { change_set_id: 'x', proposals: 3 }],
      'POST /admin/schools/1/unpublish': [204, null],
      'POST /admin/schools/1/verify': [204, null],
    },
  })
}

describe('publish actions', () => {
  it('a draft can be sent for publishing, with its draft parts', async () => {
    const { api } = await renderSchool(school())

    expect(await screen.findByRole('checkbox', { name: /Also its draft majors/ })).toBeChecked()
    await user.click(screen.getByRole('button', { name: 'Publish' }))

    expect(await screen.findByText('Sent 3 records to review for publishing.')).toBeInTheDocument()
    expect(api.calls('POST /admin/schools/1/publish')[0].body).toEqual({ include_children: true })
  })

  it('says when publishing is already waiting', async () => {
    await renderSchool(school({ pending: { status: 'published' } }))

    expect(await screen.findByText('Publishing is waiting for review')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Publish' })).not.toBeInTheDocument()
  })

  it('a published record can be unpublished or marked as checked', async () => {
    const { api } = await renderSchool(school({ status: 'published', last_verified_at: '2026-11-30T00:00:00Z' }))

    await user.click(await screen.findByRole('button', { name: 'Mark as checked today' }))
    expect(await screen.findByText('Marked as checked today.')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Unpublish' }))
    await waitFor(() => expect(api.calls('POST /admin/schools/1/unpublish')).toHaveLength(1))
    expect(window.confirm).toHaveBeenCalled()
    expect(api.calls('POST /admin/schools/1/verify')).toHaveLength(1)
  })
})
