import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import i18n from 'i18next'
import { describe, expect, it } from 'vitest'

import type { ScholarshipCard, ScholarshipDetail } from '@/lib/scholarships'
import { renderApp } from '@/test/render'

const user = userEvent.setup()

function card(overrides: Partial<ScholarshipCard> = {}): ScholarshipCard {
  return {
    id: 1,
    slug: 'sakura-foundation',
    name_ja: 'さくら国際交流財団奨学金',
    name_en: 'Sakura International Exchange Foundation Scholarship',
    provider_type: 'private_foundation',
    provider_ja: 'さくら国際交流財団',
    provider_en: 'Sakura International Exchange Foundation',
    amount_type: 'monthly',
    amount: 50_000,
    reduction_rate: null,
    period_ja: '2年間',
    period_en: '2 years',
    language_school_ok: false,
    apply_before_entry: true,
    can_combine: false,
    jlpt_min_level: null,
    tags_en: ['Apply before entry', 'Interview'],
    tags_ja: ['入学前に応募', '面接あり'],
    application_start: '2026-12-01',
    application_end: '2099-12-21',
    last_verified_at: '2026-11-30T00:00:00Z',
    source_url: 'https://example.com/sakura',
    ...overrides,
  }
}

const list = (items: ScholarshipCard[], total = items.length) =>
  [200, { items, total, page: 1, per_page: 20 }] as [number, unknown]

function lastQuery(api: Awaited<ReturnType<typeof renderApp>>['api']) {
  const calls = api.calls('GET /scholarships')
  return calls[calls.length - 1].query
}

describe('Scholarships page', () => {
  it('shows scholarship cards like the design', async () => {
    await renderApp('/scholarships', { api: { 'GET /scholarships': list([card()]) } })

    const result = await screen.findByRole('article')
    expect(within(result).getByText('Private foundation')).toBeInTheDocument()
    expect(within(result).getByRole('link', { name: 'Sakura International Exchange Foundation Scholarship' })).toHaveAttribute(
      'href',
      '/scholarships/sakura-foundation',
    )
    expect(result).toHaveTextContent('Sakura International Exchange Foundation')
    expect(result).toHaveTextContent('¥50,000 / month')
    expect(result).toHaveTextContent('2 years')
    expect(within(result).getByText('Interview')).toBeInTheDocument()
    expect(result).toHaveTextContent('Dec 21, 2099')
    expect(screen.getByText('1 scholarship')).toBeInTheDocument()
  })

  it('shows yearly amounts, tuition reductions and closed deadlines', async () => {
    await renderApp('/scholarships', {
      api: {
        'GET /scholarships': list([
          card({ id: 2, slug: 'a', amount_type: 'yearly', amount: 200_000 }),
          card({ id: 3, slug: 'b', amount_type: 'tuition_reduction', amount: null, reduction_rate: 30 }),
          card({ id: 4, slug: 'c', application_end: '2020-01-01' }),
        ]),
      },
    })

    const [yearly, reduction, old] = await screen.findAllByRole('article')
    expect(yearly).toHaveTextContent('¥200,000 / year')
    expect(reduction).toHaveTextContent('30% off tuition')
    expect(old).toHaveTextContent('Closed')
  })

  it('filters by provider tab, eligibility and amount (in the URL)', async () => {
    const { api, router } = await renderApp('/scholarships', { api: { 'GET /scholarships': list([card()]) } })
    await screen.findByRole('article')

    await user.click(screen.getByRole('button', { name: 'Government / JASSO' }))
    await user.click(screen.getByRole('checkbox', { name: 'Studying at a language school' }))
    await user.selectOptions(screen.getByLabelText('Minimum amount / month'), '30000')

    await waitFor(() => expect(lastQuery(api).get('amount_min')).toBe('30000'))
    expect(lastQuery(api).get('provider_type')).toBe('government')
    expect(lastQuery(api).get('language_school_ok')).toBe('true')
    expect(screen.getByRole('button', { name: 'Government / JASSO' })).toHaveAttribute('aria-pressed', 'true')
    expect(router.state.location.search).toContain('provider_type=government')

    await user.click(screen.getByRole('button', { name: 'All' }))
    await waitFor(() => expect(lastQuery(api).get('provider_type')).toBeNull())
  })

  it('sorts by amount', async () => {
    const { api } = await renderApp('/scholarships', { api: { 'GET /scholarships': list([card()]) } })
    await screen.findByRole('article')

    await user.selectOptions(screen.getByLabelText('Sort by'), 'amount')

    await waitFor(() => expect(lastQuery(api).get('sort')).toBe('amount'))
  })

  it('"See all" from a school shows only that school, with a way back to all', async () => {
    const { api } = await renderApp('/scholarships?school=1', {
      api: {
        'GET /scholarships': list([card()]),
        'GET /schools/1': [200, { id: 1, slug: 'minato-intl', name_ja: '港国際大学', name_en: 'Minato International University' }],
      },
    })

    expect(await screen.findByRole('link', { name: 'Minato International University' })).toHaveAttribute(
      'href',
      '/schools/minato-intl',
    )
    expect(lastQuery(api).get('school')).toBe('1')

    await user.click(screen.getByRole('button', { name: 'Show all scholarships' }))
    await waitFor(() => expect(lastQuery(api).get('school')).toBeNull())
  })

  it('explains when nothing matches', async () => {
    await renderApp('/scholarships?can_combine=true', { api: { 'GET /scholarships': list([]) } })

    expect(await screen.findByText('No scholarships match these filters.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Clear all filters' })).toBeInTheDocument()
  })

  it('works in Japanese', async () => {
    await i18n.changeLanguage('ja')
    await renderApp('/scholarships', { api: { 'GET /scholarships': list([card()]) } })

    const result = await screen.findByRole('article')
    expect(within(result).getByRole('link', { name: 'さくら国際交流財団奨学金' })).toBeInTheDocument()
    expect(result).toHaveTextContent('月額￥50,000')
    expect(screen.getByRole('button', { name: '国・JASSO' })).toBeInTheDocument()
  })
})

const DETAIL: ScholarshipDetail = {
  ...card({ slug: 'minato-tuition-reduction', amount_type: 'tuition_reduction', amount: null, reduction_rate: 30, can_combine: true, jlpt_min_level: 'N2' }),
  description_ja: null,
  description_en: 'A 30% tuition reduction for students with good grades.',
  url: 'https://example.com/minato/reduction',
  schools: [{ id: 1, slug: 'minato-intl', type: 'university', name_ja: '港国際大学', name_en: 'Minato International University', prefecture: 'tokyo' }],
}

describe('Scholarship detail page', () => {
  it('shows the details', async () => {
    await renderApp('/scholarships/minato-tuition-reduction', {
      api: { 'GET /scholarships/minato-tuition-reduction': [200, DETAIL] },
    })

    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent(
      'Sakura International Exchange Foundation Scholarship',
    )
    expect(screen.getByText('30% off tuition')).toBeInTheDocument()
    expect(screen.getByText('A 30% tuition reduction for students with good grades.')).toBeInTheDocument()
    expect(screen.getByText('JLPT N2 or above')).toBeInTheDocument()
    // Eligibility: yes/no is also told to screen readers
    expect(screen.getByText('Can combine with others').textContent).toContain(': Yes')
    expect(screen.getByText('Studying at a language school').textContent).toContain(': No')
    expect(screen.getByRole('link', { name: /Official page/ })).toHaveAttribute('href', 'https://example.com/minato/reduction')
    expect(screen.getByRole('link', { name: 'Minato International University' })).toHaveAttribute('href', '/schools/minato-intl')
  })

  it('shows "not found"', async () => {
    await renderApp('/scholarships/nope', {
      api: { 'GET /scholarships/nope': [404, { error: { code: 'not_found', message: 'x' } }] },
    })

    expect(await screen.findByRole('heading', { name: 'Scholarship not found' })).toBeInTheDocument()
  })

  it('the card links to the detail page', async () => {
    const { router } = await renderApp('/scholarships', {
      api: { 'GET /scholarships': list([card({ slug: 'minato-tuition-reduction' })]), 'GET /scholarships/minato-tuition-reduction': [200, DETAIL] },
    })

    await user.click(await screen.findByRole('link', { name: /^Details:/ }))

    await waitFor(() => expect(router.state.location.pathname).toBe('/scholarships/minato-tuition-reduction'))
    expect(await screen.findByText('30% off tuition')).toBeInTheDocument()
  })
})
