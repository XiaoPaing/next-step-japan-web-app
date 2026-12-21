import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import type { Meta, SchoolCard } from '@/lib/catalog'
import type { CompareItem, CompareLists } from '@/lib/compare'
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
  ownerships: ['private', 'public'],
  exam_types: [],
  provider_types: [],
}

const NAMES = ['Minato University', 'Shibuya College', 'Naniwa Tech', 'Hakata College']

function card(id: number): SchoolCard {
  return {
    id, slug: `school-${id}`, type: 'university', name_ja: `学校${id}`, name_en: NAMES[id - 1], ownership: 'private',
    prefecture: 'tokyo', city_ja: null, city_en: null, has_english_program: false, has_dormitory: false, emblem_url: null,
    majors_count: 1, tuition_min: null, next_deadline: null, next_open_campus: null, jlpt_easiest: null,
    eju_required: false, last_verified_at: null, source_url: null,
  }
}

function item(id: number, overrides: Partial<CompareItem> = {}): CompareItem {
  return {
    id, name_ja: `学校${id}`, name_en: NAMES[id - 1],
    school: { id, slug: `school-${id}`, type: 'university', name_ja: `学校${id}`, name_en: NAMES[id - 1], prefecture: 'tokyo', city_ja: '港区', city_en: 'Minato', ownership: 'private', emblem_url: null },
    tuition: 1_000_000, entrance_fee: 200_000, majors_count: 3, exam_types: ['eju'], jlpt_easiest: 'N2', eju: 'required',
    next_deadline: '2027-01-09', next_open_campus: null, has_english_program: false, has_dormitory: true,
    last_verified_at: '2026-11-30T00:00:00Z', ...overrides,
  }
}

/** A tiny compare server: PUT saves the selection, GET /compare returns the picked items. */
function compareServer(start: Partial<CompareLists> = {}, items: Record<number, CompareItem> = {}) {
  let lists: CompareLists = { school: [], major: [], ...start }
  return {
    'GET /compare/lists': () => [200, lists] as [number, unknown],
    'PUT /compare/lists/school': (call: Call) => {
      lists = { ...lists, school: (call.body as { target_ids: number[] }).target_ids }
      return [200, lists] as [number, unknown]
    },
    'PUT /compare/lists/major': (call: Call) => {
      lists = { ...lists, major: (call.body as { target_ids: number[] }).target_ids }
      return [200, lists] as [number, unknown]
    },
    'GET /compare': (call: Call) => {
      const ids = (call.query.get('ids') ?? '').split(',').filter(Boolean).map(Number)
      return [200, { type: call.query.get('type'), items: ids.map((i) => items[i] ?? item(i)), missing: [] }] as [number, unknown]
    },
  }
}

const SEARCH = {
  'GET /meta': [200, META],
  'GET /schools': [200, { items: [1, 2, 3, 4].map(card), total: 4, page: 1, per_page: 20 }],
} as Record<string, [number, unknown]>

const compareButton = (name: string) => screen.findByRole('button', { name: `Compare: ${name}` })

describe('picking schools to compare', () => {
  it('adds schools; the tray shows them and opens the compare page', async () => {
    const { api } = await renderApp('/schools', { api: { ...SEARCH, ...signedInAs(makeUser()), ...compareServer() } })

    await user.click(await compareButton('Minato University'))
    expect(api.calls('PUT /compare/lists/school')[0].body).toEqual({ target_ids: [1] })
    const tray = await screen.findByRole('region', { name: 'Compare 1 of 3' })
    expect(await within(tray).findByText('Minato University')).toBeInTheDocument()
    expect(within(tray).getAllByText('Empty slot')).toHaveLength(2)
    expect(within(tray).getByText('Add one more to compare')).toBeInTheDocument()

    await user.click(await compareButton('Shibuya College'))
    const full = await screen.findByRole('region', { name: 'Compare 2 of 3' })
    expect(await within(full).findByRole('link', { name: /Compare now/ })).toHaveAttribute('href', '/compare?type=school')
    expect(await compareButton('Minato University')).toHaveAttribute('aria-pressed', 'true')
  })

  it('blocks a 4th with a message', async () => {
    const { api } = await renderApp('/schools', {
      api: { ...SEARCH, ...signedInAs(makeUser()), ...compareServer({ school: [1, 2, 3] }) },
    })
    await screen.findByRole('region', { name: 'Compare 3 of 3' })

    await user.click(await compareButton('Hakata College'))

    expect(await screen.findByRole('alert')).toHaveTextContent('You can compare up to 3. Remove one first.')
    expect(api.calls('PUT /compare/lists/school')).toHaveLength(0)
  })

  it('removes a school from the tray', async () => {
    const { api } = await renderApp('/schools', {
      api: { ...SEARCH, ...signedInAs(makeUser()), ...compareServer({ school: [1, 2] }) },
    })

    await user.click(await screen.findByRole('button', { name: 'Remove Minato University from compare' }))

    expect(api.calls('PUT /compare/lists/school')[0].body).toEqual({ target_ids: [2] })
    expect(await screen.findByRole('region', { name: 'Compare 1 of 3' })).toBeInTheDocument()
  })

  it('sends guests to sign in', async () => {
    const { router } = await renderApp('/schools', { api: SEARCH })

    await user.click(await compareButton('Minato University'))

    await waitFor(() => expect(router.state.location.pathname).toBe('/signin'))
  })
})

describe('compare page', () => {
  function comparePage(start: Partial<CompareLists>, items: Record<number, CompareItem> = {}, path = '/compare?type=school') {
    return renderApp(path, { api: { 'GET /meta': [200, META], ...signedInAs(makeUser()), ...compareServer(start, items) } })
  }

  it('shows the same rows for each school, marks differences and missing values', async () => {
    await comparePage({ school: [1, 3] }, {
      3: item(3, { tuition: 900_000, entrance_fee: null, school: { ...item(3).school, prefecture: 'osaka', city_ja: null, city_en: null, ownership: 'public' } }),
    })

    const table = await screen.findByRole('table', { name: 'Compare schools' })
    expect(within(table).getAllByRole('columnheader')).toHaveLength(2)
    const tuition = within(table).getByRole('row', { name: /Tuition \/ year \(from\)/ })
    expect(tuition).toHaveTextContent('differs')
    expect(tuition).toHaveTextContent('¥1,000,000')
    expect(tuition).toHaveTextContent('¥900,000')
    expect(within(table).getByRole('row', { name: /Location/ })).toHaveTextContent('Minato, Tokyo')
    expect(within(table).getByRole('row', { name: /Location/ })).toHaveTextContent('Osaka')
    expect(within(table).getByRole('row', { name: /Next open campus/ })).toHaveTextContent('Ask the schoolAsk the school')
    expect(within(table).getByRole('row', { name: /^JLPT level/ })).not.toHaveTextContent('differs')
    expect(within(table).getByRole('link', { name: 'View details: Naniwa Tech' })).toHaveAttribute('href', '/schools/school-3')
  })

  it('shows each school’s logo in its circle, or the type letter without one', async () => {
    await comparePage({ school: [1, 3] }, {
      1: item(1, { school: { ...item(1).school, emblem_url: 'https://example.ac.jp/logo.png' } }),
    })

    const table = await screen.findByRole('table', { name: 'Compare schools' })
    const [withLogo, without] = within(table).getAllByRole('columnheader')
    expect(withLogo.querySelector('img')).toHaveAttribute('src', 'https://example.ac.jp/logo.png')
    expect(without.querySelector('img')).toBeNull()
    expect(without).toHaveTextContent('大')
  })

  it('highlight differences can be switched off', async () => {
    await comparePage({ school: [1, 3] }, { 3: item(3, { tuition: 900_000 }) })
    const row = await screen.findByRole('row', { name: /Tuition/ })
    expect(row.className).toContain('bg-coral')

    await user.click(screen.getByRole('button', { name: 'Highlight differences' }))

    expect(row.className).not.toContain('bg-coral')
  })

  it('removes a column', async () => {
    const { api } = await comparePage({ school: [1, 2, 3] })
    await screen.findByText('3 of 3 selected')

    await user.click(screen.getByRole('button', { name: 'Remove Shibuya College from compare' }))

    expect(api.calls('PUT /compare/lists/school')[0].body).toEqual({ target_ids: [1, 3] })
    expect(await screen.findByText('2 of 3 selected')).toBeInTheDocument()
  })

  it('majors first, with the school name in each column', async () => {
    await comparePage({ major: [1, 2] }, {
      1: item(1, { name_en: 'Computer Science', capacity: 120, intl_quota: 20 }),
      2: item(2, { name_en: 'Game Design', capacity: null, intl_quota: null }),
    }, '/compare')

    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent('Compare majors')
    expect(await screen.findByText('Minato University · Computer Science')).toBeInTheDocument()
    expect(screen.getByRole('row', { name: /International quota/ })).toHaveTextContent('20 seats')
    expect(screen.getByRole('link', { name: 'View details: Computer Science' })).toHaveAttribute('href', '/schools/school-1?major=1')
  })

  it('explains how to start when nothing is picked', async () => {
    await comparePage({})

    expect(await screen.findByText('Nothing to compare yet')).toBeInTheDocument()
  })
})
