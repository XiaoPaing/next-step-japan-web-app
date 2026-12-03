import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import type { CalendarData } from '@/lib/events'
import { makeUser, signedInAs } from '@/test/mockApi'
import { renderApp } from '@/test/render'

const user = userEvent.setup()

const school = { id: 1, slug: 'minato-intl', type: 'university', name_ja: '港国際大学', name_en: 'Minato University', prefecture: 'tokyo', website: 'https://example.com/minato' } as const

const DATA: CalendarData = {
  events: [
    {
      id: 5, title_ja: 'オープンキャンパス', title_en: 'Open Campus for international students',
      start_at: '2027-01-15T01:00:00Z', end_at: '2027-01-15T04:00:00Z', place_ja: '芝浦キャンパス', place_en: 'Shibaura campus',
      is_online: false, for_international: true, reservation_url: null, last_verified_at: null, source_url: null,
      school, campus: null,
    },
  ],
  deadlines: [
    {
      id: 9, date: '2027-01-20', name_ja: '私費外国人留学生入試', name_en: 'International student admission',
      major: { id: 12, name_ja: '情報科学科', name_en: 'Computer Science' }, school, source_url: null,
    },
  ],
}

function calendarApp(path = '/open-campus?month=2027-01', extra: Record<string, unknown> = {}) {
  return renderApp(path, { api: { 'GET /events': [200, DATA], ...extra } as never })
}

describe('open campus calendar', () => {
  it('asks for the shown month and marks days with events and deadlines', async () => {
    const { api } = await calendarApp()

    expect(screen.getByRole('heading', { level: 2, name: 'January 2027' })).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: 'January 15, 2027 · 1 item' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'January 20, 2027 · 1 item' })).toBeInTheDocument()
    expect(api.calls('GET /events')[0].query.get('from')).toBe('2027-01-01')
    expect(api.calls('GET /events')[0].query.get('to')).toBe('2027-01-31')
  })

  it('shows the chosen day with calendar links', async () => {
    await calendarApp()

    await user.click(await screen.findByRole('button', { name: 'January 15, 2027 · 1 item' }))

    const panel = screen.getByRole('region', { name: 'January 15, 2027' })
    expect(within(panel).getByText('Open Campus for international students')).toBeInTheDocument()
    const google = within(panel).getByRole('link', { name: /^Add to Google Calendar/ })
    expect(new URL(google.getAttribute('href')!).searchParams.get('dates')).toBe('20270115T010000Z/20270115T040000Z')
    expect(within(panel).getByRole('link', { name: /^Download \.ics/ })).toHaveAttribute('href', '/api/v1/events/5.ics?lang=en')
    expect(within(panel).getByRole('link', { name: /View school/ })).toHaveAttribute('href', '/schools/minato-intl')
  })

  it('a deadline is an all-day item linked to its major', async () => {
    await calendarApp('/open-campus?month=2027-01&day=2027-01-20')

    const panel = await screen.findByRole('region', { name: 'January 20, 2027' })
    expect(await within(panel).findByText('Minato University · Computer Science')).toBeInTheDocument()
    const google = within(panel).getByRole('link', { name: /^Add to Google Calendar/ })
    expect(new URL(google.getAttribute('href')!).searchParams.get('dates')).toBe('20270120/20270121')
    expect(within(panel).getByRole('link', { name: /^Download \.ics/ })).toHaveAttribute('href', '/api/v1/deadlines/9.ics?lang=en')
    expect(within(panel).getByRole('link', { name: /View school/ })).toHaveAttribute('href', '/schools/minato-intl?major=12')
  })

  it('moves between months', async () => {
    const { api } = await calendarApp()
    await screen.findByRole('button', { name: 'January 15, 2027 · 1 item' })

    await user.click(screen.getByRole('button', { name: 'Next month' }))

    expect(await screen.findByRole('heading', { level: 2, name: 'February 2027' })).toBeInTheDocument()
    await waitFor(() => expect(api.calls('GET /events').at(-1)!.query.get('from')).toBe('2027-02-01'))
  })

  it('list view groups the month by day', async () => {
    await calendarApp()

    await user.click(screen.getByRole('tab', { name: 'List' }))

    expect(await screen.findByRole('region', { name: 'January 15, 2027' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'January 20, 2027' })).toBeInTheDocument()
  })

  it('“My favorites only” sends guests to sign in', async () => {
    const { router } = await calendarApp()

    await user.click(screen.getByRole('button', { name: 'My favorites only' }))

    await waitFor(() => expect(router.state.location.pathname).toBe('/signin'))
    expect(decodeURIComponent(router.state.location.search)).toContain('mine=1')
  })

  it('“My favorites only” asks the API for my favorites', async () => {
    const { api } = await calendarApp('/open-campus?month=2027-01', { ...signedInAs(makeUser()), 'GET /me/calendar-feed': [200, { token: 'abc' }] })
    await screen.findByRole('button', { name: 'January 15, 2027 · 1 item' })

    await user.click(screen.getByRole('button', { name: 'My favorites only' }))

    await waitFor(() => expect(api.calls('GET /events').at(-1)!.query.get('mine')).toBe('true'))
    expect(screen.getByRole('button', { name: 'My favorites only' })).toHaveAttribute('aria-pressed', 'true')
  })
})

describe('subscribe to my calendar', () => {
  it('guests are asked to sign in', async () => {
    await calendarApp()

    expect(screen.getByRole('link', { name: 'Sign in to get your link' })).toHaveAttribute('href', '/signin?next=%2Fopen-campus')
  })

  it('shows my link, copies it, and can make a new one', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    const { api } = await calendarApp('/open-campus?month=2027-01', {
      ...signedInAs(makeUser()),
      'GET /me/calendar-feed': [200, { token: 'old-token' }],
      'POST /me/calendar-feed': [200, { token: 'new-token' }],
    })

    const link = await screen.findByRole('textbox', { name: 'Your personal calendar link' })
    await waitFor(() => expect(link).toHaveValue('http://localhost:3000/api/v1/calendar/old-token.ics'))
    await user.click(screen.getByRole('button', { name: /Copy/ }))
    expect(writeText).toHaveBeenCalledWith('http://localhost:3000/api/v1/calendar/old-token.ics')
    expect(screen.getByRole('button', { name: /Copied/ })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Make a new link' }))
    expect(screen.getByText(/The old link will stop working/)).toBeInTheDocument()
    await user.click(screen.getAllByRole('button', { name: 'Make a new link' })[0])

    await waitFor(() => expect(link).toHaveValue('http://localhost:3000/api/v1/calendar/new-token.ics'))
    expect(api.calls('POST /me/calendar-feed')).toHaveLength(1)
  })
})
