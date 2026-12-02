import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import type { Meta, SchoolCard } from '@/lib/catalog'
import type { Favorite, FavoriteKey } from '@/lib/favorites'
import { makeUser, signedInAs } from '@/test/mockApi'
import { renderApp } from '@/test/render'

const user = userEvent.setup()

const META: Meta = {
  prefectures: [{ code: 'tokyo', name_en: 'Tokyo', name_ja: '東京都', region: 'kanto' }],
  regions: ['kanto'],
  fields: ['it'],
  school_types: ['university', 'junior_college', 'vocational', 'college'],
  ownerships: ['private'],
  exam_types: [],
  provider_types: [],
}

const CARD: SchoolCard = {
  id: 1, slug: 'minato-intl', type: 'university', name_ja: '港国際大学', name_en: 'Minato International University',
  ownership: 'private', prefecture: 'tokyo', city_ja: '港区', city_en: 'Minato', has_english_program: false,
  has_dormitory: false, emblem_url: null, majors_count: 1, tuition_min: null, next_deadline: null,
  next_open_campus: null, jlpt_easiest: null, eju_required: false, last_verified_at: null, source_url: null,
}

const SEARCH = {
  'GET /meta': [200, META],
  'GET /schools': [200, { items: [CARD], total: 1, page: 1, per_page: 20 }],
} as Record<string, [number, unknown]>

/** A tiny favorites server: POST adds, DELETE removes, GET /ids lists. */
function favoritesServer(start: FavoriteKey[] = []) {
  let keys = [...start]
  let next = 100
  return {
    'GET /favorites/ids': () => [200, keys] as [number, unknown],
    'POST /favorites': (call: { body: unknown }) => {
      const body = call.body as { target_type: FavoriteKey['target_type']; target_id: number }
      const key = { id: next++, ...body }
      keys = [...keys, key]
      return [201, key] as [number, unknown]
    },
    ...Object.fromEntries(
      [7, 100].map((id) => [`DELETE /favorites/${id}`, () => {
        keys = keys.filter((k) => k.id !== id)
        return [204, null] as [number, unknown]
      }]),
    ),
  }
}

const heart = () => screen.findByRole('button', { name: 'Favorite: Minato International University' })

describe('heart button', () => {
  it('sends guests to sign in, and back to the same page', async () => {
    const { router } = await renderApp('/schools', { api: SEARCH })

    await user.click(await heart())

    await waitFor(() => expect(router.state.location.pathname).toBe('/signin'))
    expect(router.state.location.search).toBe('?next=%2Fschools')
  })

  it('adds and removes a favorite', async () => {
    const { api } = await renderApp('/schools', {
      api: { ...SEARCH, ...signedInAs(makeUser()), ...favoritesServer() },
    })
    const button = await heart()
    await waitFor(() => expect(api.calls('GET /favorites/ids')).toHaveLength(1))
    expect(button).toHaveAttribute('aria-pressed', 'false')

    await user.click(button)
    expect(button).toHaveAttribute('aria-pressed', 'true') // at once, before the server answers
    expect(api.calls('POST /favorites')[0].body).toEqual({ target_type: 'school', target_id: 1 })

    await waitFor(() => expect(api.calls('GET /favorites/ids').length).toBeGreaterThan(1)) // real id loaded
    await user.click(button)
    await waitFor(() => expect(api.calls('DELETE /favorites/100')).toHaveLength(1))
    expect(button).toHaveAttribute('aria-pressed', 'false')
  })

  it('shows hearts that are already favorites', async () => {
    await renderApp('/schools', {
      api: { ...SEARCH, ...signedInAs(makeUser()), ...favoritesServer([{ id: 7, target_type: 'school', target_id: 1 }]) },
    })

    await waitFor(async () => expect(await heart()).toHaveAttribute('aria-pressed', 'true'))
  })

  it('changes back when saving fails', async () => {
    await renderApp('/schools', {
      api: {
        ...SEARCH,
        ...signedInAs(makeUser()),
        'GET /favorites/ids': [200, []],
        'POST /favorites': [404, { error: { code: 'not_found', message: 'Nothing to favorite with this id.' } }],
      },
    })
    const button = await heart()

    await user.click(button)

    await waitFor(() => expect(button).toHaveAttribute('aria-pressed', 'false'))
  })
})

// ---------- My page ----------

const school = { id: 1, slug: 'minato-intl', type: 'university', name_ja: '港国際大学', name_en: 'Minato International University', prefecture: 'tokyo' } as const

const FAVORITES: Favorite[] = [
  {
    id: 7, target_type: 'school', target_id: 1, created_at: '2026-12-01T00:00:00Z',
    item: { name_ja: '港国際大学', name_en: 'Minato International University', school, city_ja: '港区', city_en: 'Minato', next_open_campus: '2026-12-12T01:00:00Z', next_deadline: null },
  },
  {
    id: 8, target_type: 'major', target_id: 12, created_at: '2026-12-01T00:00:00Z',
    item: { name_ja: '情報科学科', name_en: 'Computer Science', school, next_deadline: '2027-01-09' },
  },
  {
    id: 9, target_type: 'scholarship', target_id: 3, created_at: '2026-12-01T00:00:00Z',
    item: { name_ja: 'さくら奨学金', name_en: 'Sakura Scholarship', slug: 'sakura', provider_ja: 'さくら財団', provider_en: 'Sakura Foundation', provider_type: 'private_foundation', amount_type: 'monthly', amount: 50_000, reduction_rate: null, next_deadline: null },
  },
  { id: 10, target_type: 'event', target_id: 5, created_at: '2026-12-01T00:00:00Z', item: null },
]

function myPage(start: Favorite[] = FAVORITES) {
  let favorites = start
  return renderApp('/me', {
    api: {
      ...signedInAs(makeUser({ display_name: 'Hset', email: 'hset@example.com', jlpt_level: 'N2' })),
      'GET /meta': [200, META],
      'GET /favorites': () => [200, favorites],
      'GET /favorites/ids': () => [200, favorites.map(({ id, target_type, target_id }) => ({ id, target_type, target_id }))],
      'DELETE /favorites/8': () => {
        favorites = favorites.filter((f) => f.id !== 8)
        return [204, null]
      },
    },
  })
}

describe('My page', () => {
  it('shows the profile and every favorite with its next date and link', async () => {
    await myPage()

    expect(screen.getByText('hset@example.com')).toBeInTheDocument()
    expect(screen.getByText('Student · JLPT N2')).toBeInTheDocument()

    const schoolLink = await screen.findByRole('link', { name: 'Minato International University' })
    expect(schoolLink).toHaveAttribute('href', '/schools/minato-intl')
    expect(await screen.findByText('University · Minato, Tokyo')).toBeInTheDocument()
    expect(screen.getByText(/^Open campus Dec 12/)).toBeInTheDocument()

    expect(screen.getByRole('link', { name: 'Computer Science' })).toHaveAttribute('href', '/schools/minato-intl?major=12')
    expect(screen.getByText(/^Deadline Jan 9/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Sakura Scholarship' })).toHaveAttribute('href', '/scholarships/sakura')
    expect(screen.getByText('No longer available')).toBeInTheDocument() // the event was unpublished
  })

  it('filters with the tabs', async () => {
    await myPage()
    await screen.findByRole('link', { name: 'Computer Science' })

    await user.click(screen.getByRole('tab', { name: /Majors/ }))

    const panel = screen.getByRole('tabpanel')
    expect(within(panel).getAllByRole('listitem')).toHaveLength(1)
    expect(within(panel).getByRole('link', { name: 'Computer Science' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: /Majors/ })).toHaveAttribute('aria-selected', 'true')
  })

  it('removes a favorite from the list at once', async () => {
    const { api } = await myPage()
    await screen.findByRole('link', { name: 'Computer Science' })

    await user.click(screen.getByRole('button', { name: 'Favorite: Computer Science' }))

    await waitFor(() => expect(screen.queryByRole('link', { name: 'Computer Science' })).not.toBeInTheDocument())
    expect(api.calls('DELETE /favorites/8')).toHaveLength(1)
  })

  it('explains what to do when there are no favorites', async () => {
    await myPage([])

    const empty = (await screen.findByText('No favorites yet')).closest('div')!
    expect(within(empty).getByRole('link', { name: 'Schools' })).toHaveAttribute('href', '/schools')
  })
})
