import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import i18n from 'i18next'
import { describe, expect, it } from 'vitest'

import type { Meta, SchoolCard } from '@/lib/catalog'
import type { Call } from '@/test/mockApi'
import { renderApp } from '@/test/render'

const user = userEvent.setup()

const META: Meta = {
  prefectures: [
    { code: 'tokyo', name_en: 'Tokyo', name_ja: '東京都', region: 'kanto' },
    { code: 'osaka', name_en: 'Osaka', name_ja: '大阪府', region: 'kansai' },
  ],
  regions: ['kanto', 'kansai'],
  fields: ['it', 'business', 'design', 'japanese', 'engineering'],
  school_types: ['university', 'junior_college', 'vocational', 'college'],
  ownerships: ['national', 'public', 'private'],
  exam_types: ['eju', 'own_exam', 'interview', 'essay', 'documents'],
  provider_types: [],
}

function card(overrides: Partial<SchoolCard> = {}): SchoolCard {
  return {
    id: 1,
    slug: 'minato-intl',
    type: 'university',
    name_ja: '港国際大学',
    name_en: 'Minato International University',
    ownership: 'private',
    prefecture: 'tokyo',
    city_ja: '港区',
    city_en: 'Minato',
    has_english_program: true,
    has_dormitory: true,
    emblem_url: null,
    majors_count: 3,
    tuition_min: 1_050_000,
    next_deadline: '2027-01-09',
    next_open_campus: null,
    jlpt_easiest: 'N2',
    eju_required: true,
    last_verified_at: '2026-11-30T00:00:00Z',
    source_url: null,
    ...overrides,
  }
}

const page = (items: SchoolCard[], total = items.length) =>
  [200, { items, total, page: 1, per_page: 20 }] as [number, unknown]

async function renderSearch(path = '/schools', schools: [number, unknown] | ((c: Call) => [number, unknown]) = page([card()])) {
  return await renderApp(path, { api: { 'GET /meta': [200, META], 'GET /schools': schools } })
}

/** The query of the most recent /schools request. */
function lastQuery(api: Awaited<ReturnType<typeof renderApp>>['api']): URLSearchParams {
  const calls = api.calls('GET /schools')
  return calls[calls.length - 1].query
}

describe('Find your school', () => {
  it('shows result cards like the design', async () => {
    await renderSearch()

    const result = await screen.findByRole('article')
    expect(within(result).getByRole('link', { name: 'Minato International University' })).toHaveAttribute(
      'href',
      '/schools/minato-intl',
    )
    expect(result).toHaveTextContent('Tokyo · Minato · Private')
    for (const tag of ['University', 'JLPT N2', 'EJU required', 'English program']) {
      expect(within(result).getByText(tag)).toBeInTheDocument()
    }
    expect(result).toHaveTextContent('¥1,050,000/yr')
    expect(result).toHaveTextContent('Jan 9, 2027')
    expect(screen.getByText('1 school matches')).toBeInTheDocument()
  })

  it('shows "No EJU" only when a route without EJU is known', async () => {
    await renderSearch('/schools', page([card({ eju_required: false }), card({ id: 2, slug: 'unknown', eju_required: null })]))

    const [known, unknown] = await screen.findAllByRole('article')
    expect(within(known).getByText('No EJU')).toBeInTheDocument()
    expect(unknown).not.toHaveTextContent(/EJU/)
  })

  it('marks English-less names as "JA only"', async () => {
    await renderSearch('/schools', page([card({ name_en: null })]))

    const result = await screen.findByRole('article')
    expect(result).toHaveTextContent('港国際大学')
    expect(within(result).getByText('JA only')).toBeInTheDocument()
  })

  it('shows Japanese names in Japanese', async () => {
    await i18n.changeLanguage('ja')
    await renderSearch()

    const result = await screen.findByRole('article')
    expect(within(result).getByRole('link', { name: '港国際大学' })).toBeInTheDocument()
    expect(result).toHaveTextContent('東京都 · 港区 · 私立')
    expect(result).toHaveTextContent('2027年1月9日')
  })

  it('shows "Open campus soon" when one is close', async () => {
    const soon = new Date(Date.now() + 5 * 86_400_000).toISOString()
    await renderSearch('/schools', page([card({ next_open_campus: soon })]))

    expect(await screen.findByText('Open campus soon')).toBeInTheDocument()
  })

  it('starts from the filters in the URL', async () => {
    const { api } = await renderSearch('/schools?field=it&prefecture=tokyo&jlpt=N2')

    await screen.findByRole('article')
    const query = lastQuery(api)
    expect(query.getAll('field')).toEqual(['it'])
    expect(query.get('prefecture')).toBe('tokyo')
    expect(query.get('jlpt')).toBe('N2')
    expect(screen.getByRole('button', { name: 'IT' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'N2' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByLabelText('Region')).toHaveValue('pref:tokyo')
    // The prefecture name comes from /meta, which may answer a moment after the results.
    // (\s+: the accessible name may have extra spaces between <strong> and <span>)
    expect(
      await screen.findByRole('heading', { name: /matches\s+·\s+IT\s+·\s+Tokyo/ }),
    ).toBeInTheDocument()
  })

  it('changing a filter updates the URL and the search, back to page 1', async () => {
    const { api, router } = await renderSearch('/schools?page=2', page([card()], 45))
    await screen.findByRole('article')

    await user.click(screen.getByRole('button', { name: 'Design' }))
    await user.click(screen.getByRole('checkbox', { name: 'Vocational (専門学校)' }))
    await user.click(screen.getByRole('checkbox', { name: 'No EJU required' }))
    await user.selectOptions(screen.getByLabelText('Region'), 'region:kansai')

    await waitFor(() => expect(lastQuery(api).get('region')).toBe('kansai'))
    const query = lastQuery(api)
    expect(query.getAll('field')).toEqual(['design'])
    expect(query.getAll('type')).toEqual(['vocational'])
    expect(query.get('no_eju')).toBe('true')
    expect(query.get('page')).toBeNull() // back to page 1
    expect(router.state.location.search).toContain('field=design')
  })

  it('tapping the chosen JLPT level again clears it', async () => {
    const { router } = await renderSearch('/schools?jlpt=N3')
    await screen.findByRole('article')

    await user.click(screen.getByRole('button', { name: 'N3' }))

    expect(router.state.location.search).not.toContain('jlpt')
  })

  it('searches after typing stops', async () => {
    const { api } = await renderSearch()
    await screen.findByRole('article')

    await user.type(screen.getByRole('searchbox', { name: 'Search schools' }), 'minato')

    await waitFor(() => expect(lastQuery(api).get('q')).toBe('minato'), { timeout: 2000 })
    // Not one request per letter
    expect(api.calls('GET /schools').filter((c) => c.query.has('q'))).toHaveLength(1)
  })

  it('sorts', async () => {
    const { api } = await renderSearch()
    await screen.findByRole('article')

    await user.selectOptions(screen.getByLabelText('Sort by'), 'tuition')

    await waitFor(() => expect(lastQuery(api).get('sort')).toBe('tuition'))
  })

  it('has pages when there are many results', async () => {
    const { api } = await renderSearch('/schools', page([card()], 45))
    await screen.findByRole('article')

    await user.click(screen.getByRole('button', { name: 'Page 2' }))

    await waitFor(() => expect(lastQuery(api).get('page')).toBe('2'))
    expect(screen.getByRole('button', { name: 'Page 3' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Page 4' })).not.toBeInTheDocument()
  })

  it('explains when nothing matches, and can clear the filters', async () => {
    const { router } = await renderSearch('/schools?field=design&no_eju=true', page([]))

    expect(await screen.findByText('No schools match these filters.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Clear all filters' }))

    expect(router.state.location.search).toBe('')
  })

  it('shows an error with a retry button', async () => {
    await renderSearch('/schools', [500, { error: { code: 'internal_error', message: 'x' } }])

    expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong')
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })

  it('opens the filters as a panel on phones', async () => {
    await renderSearch('/schools?field=it')
    await screen.findByRole('article')

    await user.click(screen.getByRole('button', { name: /Filters/ }))
    const dialog = screen.getByRole('dialog', { name: 'Filters' })
    expect(within(dialog).getByRole('button', { name: 'Show 1 school' })).toBeInTheDocument()

    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})
