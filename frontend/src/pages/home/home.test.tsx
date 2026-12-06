import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import type { Meta, SchoolCard } from '@/lib/catalog'
import type { HotTopic } from '@/lib/japanese'
import { makeUser, signedInAs } from '@/test/mockApi'
import { renderApp } from '@/test/render'

const user = userEvent.setup()

const META: Meta = {
  prefectures: [{ code: 'tokyo', name_en: 'Tokyo', name_ja: '東京都', region: 'kanto' }],
  regions: ['kanto', 'kansai'],
  fields: ['it', 'business', 'design', 'japanese'],
  school_types: ['university', 'junior_college', 'vocational', 'college'],
  ownerships: ['private'],
  exam_types: [],
  provider_types: [],
}

/** Today in Japan time, "2026-12-02" */
const today = new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10)

function school(overrides: Partial<SchoolCard> = {}): SchoolCard {
  return {
    id: 1, slug: 'minato-intl', type: 'university', name_ja: '港国際大学', name_en: 'Minato International University',
    ownership: 'private', prefecture: 'tokyo', city_ja: null, city_en: null, has_english_program: false,
    has_dormitory: false, emblem_url: null, majors_count: 3, tuition_min: 1_050_000, next_deadline: null,
    next_open_campus: null, jlpt_easiest: 'N2', eju_required: true, last_verified_at: null, source_url: null,
    ...overrides,
  }
}

const TOPICS: HotTopic[] = [1, 2, 3].map((position) => ({
  id: position, topic_date: today, position, title_ja: `トピック${position}`, summary_ja: 'やさしい日本語の要約です。',
  source_url: 'https://example.com', source_name: '文部科学省 (MEXT)',
  vocab: [
    { id: position * 10 + 1, word: '挑戦', reading: 'ちょうせん', meaning_en: 'challenge', jlpt_level: 'N2' },
    { id: position * 10 + 2, word: '申請', reading: 'しんせい', meaning_en: 'application', jlpt_level: 'N2' },
  ],
}))

const API = {
  'GET /meta': [200, META],
  'GET /schools': [200, {
    items: [
      school({ next_open_campus: `${today}T01:00:00Z` }),
      school({ id: 2, slug: 'hakata', name_en: 'Hakata Business Junior College', next_deadline: today }),
    ],
    total: 2, page: 1, per_page: 100,
  }],
  'GET /jp/hot-topics': [200, TOPICS],
} as Record<string, [number, unknown]>

describe('landing page', () => {
  it('the hero search opens the school search with the chosen filters', async () => {
    const { router } = await renderApp('/', { api: API })
    const form = screen.getByRole('search', { name: 'Find a school' })

    await user.selectOptions(within(form).getByLabelText('School type'), await within(form).findByRole('option', { name: 'Vocational (専門学校)' }))
    await user.selectOptions(within(form).getByLabelText('Region'), 'kansai')
    await user.selectOptions(within(form).getByLabelText('Field'), 'it')
    await user.click(within(form).getByRole('button', { name: 'Search' }))

    await waitFor(() => expect(router.state.location.pathname).toBe('/schools'))
    expect(router.state.location.search).toBe('?type=vocational&region=kansai&field=it')
  })

  it('has the popular shortcuts', async () => {
    await renderApp('/', { api: API })

    expect(screen.getByRole('link', { name: 'IT in Tokyo' })).toHaveAttribute('href', '/schools?field=it&prefecture=tokyo')
    expect(screen.getByRole('link', { name: 'No EJU required' })).toHaveAttribute('href', '/schools?no_eju=true')
  })

  it('shows today’s hot topics from the API', async () => {
    await renderApp('/', { api: API })

    const section = screen.getByRole('region', { name: /Study a little every day/ })
    expect(await within(section).findByText('トピック1')).toBeInTheDocument()
    expect(within(section).getAllByText('2 words')).toHaveLength(3)
    expect(within(section).getAllByText('N2 level')).toHaveLength(3)
    expect(within(section).getByRole('link', { name: /語彙/ })).toHaveAttribute('href', '/japanese?level=N2&category=vocab')
  })

  it('says when there are no topics yet', async () => {
    await renderApp('/', { api: { ...API, 'GET /jp/hot-topics': [200, []] } })

    expect(await screen.findByText(/Today’s topics are being prepared/)).toBeInTheDocument()
  })

  it('marks open campus days and deadlines on this month’s calendar', async () => {
    await renderApp('/', { api: API })

    const day = String(Number(today.slice(8)))
    // Same day: the deadline wins (the more urgent one)
    expect(await screen.findByRole('gridcell', { name: `${day} · Application deadline` })).toBeInTheDocument()
  })

  it('shows the next open campus with a Google Calendar link', async () => {
    await renderApp('/', { api: API })

    const link = await screen.findByRole('link', { name: 'Minato International University Open Campus' })
    expect(link).toHaveAttribute('href', '/schools/minato-intl')
    const google = screen.getByRole('link', { name: /Google Calendar/ })
    expect(new URL(google.getAttribute('href')!).searchParams.get('text')).toBe('Minato International University Open Campus')
  })

  it('the banner offers sign up to guests and My page to students', async () => {
    const guest = await renderApp('/', { api: API })
    const banner = () => screen.getByRole('region', { name: 'Ready for your next step?' })
    expect(await within(banner()).findByRole('link', { name: 'Sign up free' })).toHaveAttribute('href', '/signup')
    guest.unmount()

    await renderApp('/', { api: { ...API, ...signedInAs(makeUser()) } })
    expect(await within(banner()).findByRole('link', { name: 'My page' })).toHaveAttribute('href', '/me')
  })
})
