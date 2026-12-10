import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import type { AdminStats } from '@/lib/admin'
import { makeUser, signedInAs } from '@/test/mockApi'
import { renderApp } from '@/test/render'

const SUMMARY = { pending_proposals: 2, draft_schools: 0, draft_scholarships: 1, draft_hot_topics: 3, open_reports: 1 }
const hoursAgo = (h: number) => new Date(Date.now() - h * 3600_000).toISOString()

const STATS: AdminStats = {
  users: { total: 120, active: 118, admins: 2, verified: 100, new_7d: 5 },
  activity: { favorites: 340, saved_words: 1200, comments: 45, comments_7d: 4, open_reports: 1 },
  catalog: { schools: 30, majors: 210, scholarships: 25, upcoming_events: 12 },
  stale: {
    total: 2,
    by_kind: { schools: 1, majors: 1, admissions: 0, events: 0, scholarships: 0 },
    items: [
      { kind: 'majors', id: 11, name: '港国際大学 / 情報科学科', last_verified_at: null, edit_path: '/admin/majors/11' },
      { kind: 'schools', id: 1, name: '港国際大学', last_verified_at: '2026-08-01T00:00:00Z', edit_path: '/admin/schools/1' },
    ],
  },
  jobs: [
    { job: 'daily_reminders', last_run_at: hoursAgo(2), last_ok: true, last_message: '3 users emailed, 4 reminders', failures_7d: 0 },
    { job: 'hot_topics', last_run_at: hoursAgo(5), last_ok: false, last_message: 'Gemini answered HTTP 503: UNAVAILABLE', failures_7d: 2 },
    { job: 'publish_hot_topics', last_run_at: hoursAgo(50), last_ok: true, last_message: 'Published 3 topics.', failures_7d: 0 },
  ],
  recent_failures: [{ job: 'hot_topics', message: 'Gemini answered HTTP 503: UNAVAILABLE', ran_at: hoursAgo(5) }],
}

function renderDashboard(stats: AdminStats = STATS) {
  return renderApp('/admin', {
    api: {
      ...signedInAs(makeUser({ role: 'admin' })),
      'GET /admin/summary': [200, SUMMARY],
      'GET /admin/stats': [200, stats],
      'GET /admin/imports': [200, [
        { id: 1, target_table: 'majors', filename: 'majors.csv', status: 'succeeded', rows_total: 10, rows_ok: 9, rows_failed: 1,
          started_at: '2026-12-01T00:00:00Z', finished_at: null, started_by_name: 'Admin Hset', error_log: [] },
      ]],
    },
  })  // prettier-ignore
}

describe('Admin dashboard', () => {
  it('shows what needs attention, with links', async () => {
    await renderDashboard()
    const todo = await screen.findByRole('region', { name: 'Needs attention' })
    // The counts come from a second request (/admin/summary), so wait for them.
    expect(await within(todo).findByRole('link', { name: /Reported comments\s*1/ })).toHaveAttribute('href', '/admin/reports')
    expect(within(todo).getByRole('link', { name: /Today’s hot topic drafts\s*3/ })).toHaveAttribute('href', '/admin/hot-topics')
    expect(within(todo).getByRole('link', { name: /Changes waiting for review\s*2/ })).toBeInTheDocument()
  })

  it('shows each scheduled job: OK, failed with the reason, late', async () => {
    await renderDashboard()
    const jobs = await screen.findByRole('region', { name: 'Scheduled jobs' })

    const reminders = within(jobs).getByText('Reminder emails (08:00)').closest('li')!
    expect(within(reminders).getByText('OK')).toBeInTheDocument()
    expect(within(reminders).getByText('3 users emailed, 4 reminders')).toBeInTheDocument()

    const topics = within(jobs).getAllByText('Hot topics with AI (05:00)')[0].closest('li')!
    expect(within(topics).getByText('Failed')).toBeInTheDocument()
    expect(within(topics).getByText(/2 failures in 7 days/)).toBeInTheDocument()

    const publish = within(jobs).getByText('Publish hot topics (07:00)').closest('li')!
    expect(within(publish).getByText('Late')).toBeInTheDocument() // 50 hours ago

    expect(within(jobs).getByText('Recent problems (14 days)')).toBeInTheDocument()
  })

  it('shows the numbers', async () => {
    await renderDashboard()
    const numbers = await screen.findByRole('region', { name: 'Numbers' })
    expect(within(numbers).getByText('Users').nextSibling).toHaveTextContent('120')
    expect(within(numbers).getByText('Saved words').nextSibling).toHaveTextContent('1,200')
    expect(within(numbers).getAllByText('+5 this week')).toHaveLength(1)
  })

  it('lists records not checked for 90+ days, never-checked first, with edit links', async () => {
    await renderDashboard()
    const stale = await screen.findByRole('region', { name: /Not checked for 90\+ days \(2 records\)/ })
    const rows = within(stale).getAllByRole('row').slice(1)
    expect(rows[0]).toHaveTextContent('港国際大学 / 情報科学科')
    expect(rows[0]).toHaveTextContent('Never')
    expect(within(rows[0]).getByRole('link', { name: 'Edit' })).toHaveAttribute('href', '/admin/majors/11')
    expect(within(stale).getByText('School: 1')).toBeInTheDocument()
  })

  it('says so when everything is fresh, and shows recent imports', async () => {
    await renderDashboard({ ...STATS, stale: { total: 0, by_kind: { schools: 0, majors: 0, admissions: 0, events: 0, scholarships: 0 }, items: [] } })
    expect(await screen.findByText(/All published data was checked in the last 90 days/)).toBeInTheDocument()
    const imports = screen.getByRole('region', { name: 'Recent CSV imports' })
    expect(await within(imports).findByText('9 rows OK, 1 failed', { exact: false })).toBeInTheDocument()
  })
})
