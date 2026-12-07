import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import type { AdminUserRow, ReportedComment } from '@/lib/admin'
import { type Call, makeUser, signedInAs } from '@/test/mockApi'
import { renderApp } from '@/test/render'

const user = userEvent.setup()
const SUMMARY = { pending_proposals: 0, draft_schools: 0, draft_scholarships: 0, draft_hot_topics: 0, open_reports: 1 }
const ADMIN = makeUser({ id: 1, role: 'admin', display_name: 'Admin Hset' })

const REPORTED: ReportedComment = {
  id: 7, body: 'Buy cheap textbooks at my shop!', status: 'visible', created_at: '2026-12-01T03:00:00Z',
  author_id: 4, author_name: 'Spammer', target_type: 'major', target_id: 11,
  target_name: '港国際大学 / 情報科学科', target_path: '/schools/1?major=11',
  reports: [
    { id: 1, reason: 'Advertising', created_at: '2026-12-02T03:00:00Z', reporter_name: 'Mai', status: 'open', action: null },
    { id: 2, reason: 'Spam', created_at: '2026-12-03T03:00:00Z', reporter_name: null, status: 'open', action: null },
  ],
}  // prettier-ignore

describe('Admin → Reports', () => {
  it('shows each reported comment with all reasons, and the sidebar badge', async () => {
    await renderApp('/admin/reports', {
      api: { ...signedInAs(ADMIN), 'GET /admin/summary': [200, SUMMARY], 'GET /admin/reports': [200, [REPORTED]] },
    })

    const card = await screen.findByRole('article')
    expect(within(card).getByText('Buy cheap textbooks at my shop!')).toBeInTheDocument()
    expect(within(card).getByRole('link', { name: /港国際大学 \/ 情報科学科/ })).toHaveAttribute('href', '/schools/1?major=11')
    expect(within(card).getByText('2 reports')).toBeInTheDocument()
    expect(within(card).getByText('“Advertising”')).toBeInTheDocument()
    expect(within(card).getByText(/Former user/)).toBeInTheDocument()
    const menu = screen.getByRole('navigation', { name: 'Admin menu' })
    expect(within(menu).getByRole('link', { name: /Reports\s*1/ })).toBeInTheDocument()
  })

  it('hides the comment, which closes its reports', async () => {
    let open = [REPORTED]
    const { api } = await renderApp('/admin/reports', {
      api: {
        ...signedInAs(ADMIN),
        'GET /admin/summary': [200, SUMMARY],
        'GET /admin/reports': (call: Call) => [200, call.query.get('status') === 'open' ? open : []],
        'PATCH /admin/comments/7': () => {
          open = []
          return [200, { id: 7, status: 'hidden', closed_reports: 2 }]
        },
      },
    })

    await user.click(await screen.findByRole('button', { name: 'Hide comment' }))

    await waitFor(() => expect(api.calls('PATCH /admin/comments/7')[0].body).toEqual({ action: 'hide' }))
    expect(await screen.findByText('No reports to decide. 🎉')).toBeInTheDocument()
  })

  it('deletes only after a second click, and shows decided ones', async () => {
    const decided: ReportedComment = {
      ...REPORTED, status: 'hidden',
      reports: REPORTED.reports.map((r) => ({ ...r, status: 'resolved' as const, action: 'hidden' as const })),
    }  // prettier-ignore
    const { api } = await renderApp('/admin/reports', {
      api: {
        ...signedInAs(ADMIN),
        'GET /admin/summary': [200, SUMMARY],
        'GET /admin/reports': (call: Call) => [200, call.query.get('status') === 'open' ? [REPORTED] : [decided]],
        'PATCH /admin/comments/7': [200, { id: 7, status: 'deleted', closed_reports: 2 }],
      },
    })

    await user.click(await screen.findByRole('button', { name: 'Delete comment' }))
    expect(api.calls('PATCH /admin/comments/7')).toHaveLength(0)
    await user.click(screen.getByRole('button', { name: /Really delete/ }))
    await waitFor(() => expect(api.calls('PATCH /admin/comments/7')[0].body).toEqual({ action: 'delete' }))

    await user.click(screen.getByRole('button', { name: 'Decided' }))
    expect(await screen.findByRole('button', { name: 'Show again' })).toBeInTheDocument()
    expect(screen.getAllByText(/hidden$/).length).toBeGreaterThan(0)
  })
})

describe('Admin → Users', () => {
  const MAI: AdminUserRow = {
    id: 2, email: 'mai@example.com', display_name: 'Mai', role: 'student', is_active: true,
    email_verified: false, created_at: '2026-12-01T00:00:00Z', last_login_at: null,
  }  // prettier-ignore
  const ME: AdminUserRow = { ...MAI, id: 1, email: 'admin@example.com', display_name: 'Admin Hset', role: 'admin', email_verified: true }

  it('finds users, deactivates and promotes them; no buttons on my own row', async () => {
    let mai = MAI
    const { api } = await renderApp('/admin/users', {
      api: {
        ...signedInAs(ADMIN),
        'GET /admin/summary': [200, SUMMARY],
        'GET /admin/users': () => [200, { items: [ME, mai], total: 2, page: 1, per_page: 50 }],
        'PATCH /admin/users/2': (call: Call) => {
          mai = { ...mai, ...(call.body as Partial<AdminUserRow>) }
          return [200, mai]
        },
      },
    })

    const maiRow = (await screen.findByText('Mai')).closest('tr')!
    expect(within(maiRow).getByText(/email not confirmed/)).toBeInTheDocument()
    const myRow = screen.getByText('Admin Hset', { selector: 'p' }).closest('tr')!
    expect(within(myRow).queryByRole('button')).not.toBeInTheDocument()

    await user.click(within(maiRow).getByRole('button', { name: 'Deactivate' }))
    await waitFor(() => expect(api.calls('PATCH /admin/users/2')[0].body).toEqual({ is_active: false }))
    expect(await within(maiRow).findByText('Deactivated')).toBeInTheDocument()

    await user.click(within(maiRow).getByRole('button', { name: 'Make admin' }))
    await waitFor(() => expect(api.calls('PATCH /admin/users/2')[1].body).toEqual({ role: 'admin' }))

    await user.type(screen.getByLabelText('Name or email'), 'mai')
    await user.click(screen.getByRole('button', { name: 'Find' }))
    await waitFor(() => expect(api.calls('GET /admin/users').at(-1)!.query.get('q')).toBe('mai'))
  })
})
