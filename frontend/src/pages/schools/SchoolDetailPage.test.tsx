import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import i18n from 'i18next'
import { describe, expect, it } from 'vitest'

import { renderApp } from '@/test/render'

import { API, majorDetail, SCHOOL } from './schoolFixtures'

const user = userEvent.setup()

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

  it('marks a round whose deadline has passed as closed, and lists open rounds first', async () => {
    const base = majorDetail(10, 'International Business').admissions[0]
    const passed = { ...base, id: 201, name_en: 'Round 1', application_start: '2020-01-06', application_end: '2020-01-10' }
    const open = { ...base, id: 202, name_en: 'Round 2', application_start: '2099-01-06', application_end: '2099-01-10' }
    await renderApp('/schools/minato-intl', {
      api: { ...API, 'GET /majors/10': [200, majorDetail(10, 'International Business', { admissions: [passed, open] })] },
    })

    const panel = await screen.findByRole('region', { name: 'International Business' })
    const headings = within(panel).getAllByRole('heading', { level: 3 })
    expect(headings.map((h) => h.textContent)).toEqual(['Round 2 (2027)', 'Round 1 (2027)Closed'])
    expect(panel).toHaveTextContent('Jan 10, 2020 (Closed)')
    expect(within(panel).getByText('Jan 10, 2099').tagName).toBe('MARK') // still highlighted
  })

  it('shows "EJU required" when an admin ticked it, even without admission details', async () => {
    await renderApp('/schools/minato-intl', {
      api: {
        ...API,
        'GET /majors/10': [200, majorDetail(10, 'International Business', { admissions: [], eju_required: true })],
      },
    })

    expect(await screen.findByText(/haven’t been entered yet/)).toBeInTheDocument()
    expect(screen.getByText('EJU required')).toBeInTheDocument()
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

describe('School photo', () => {
  const withPhoto = { ...API, 'GET /schools/minato-intl': [200, { ...SCHOOL, photo_url: 'https://example.com/minato/campus.jpg' }] } as typeof API

  it('shows the campus photo with a credit linking to the official site', async () => {
    await renderApp('/schools/minato-intl', { api: withPhoto })
    const photo = await screen.findByRole('img', { name: /^Campus of / })
    expect(photo).toHaveAttribute('src', 'https://example.com/minato/campus.jpg')
    expect(screen.getByRole('link', { name: /^Photo: .* official website$/ })).toHaveAttribute('href', 'https://example.com/minato')
  })

  it('hides the photo when it no longer loads', async () => {
    await renderApp('/schools/minato-intl', { api: withPhoto })
    fireEvent.error(await screen.findByRole('img', { name: /^Campus of / }))
    expect(screen.queryByRole('img', { name: /^Campus of / })).not.toBeInTheDocument()
    expect(screen.queryByText(/^Photo: /)).not.toBeInTheDocument()
  })

  it('shows no banner when there is no photo', async () => {
    await renderApp('/schools/minato-intl', { api: API })
    await screen.findByRole('heading', { level: 1 })
    expect(screen.queryByRole('img', { name: /^Campus of / })).not.toBeInTheDocument()
  })
})
