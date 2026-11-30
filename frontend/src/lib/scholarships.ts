/**
 * Types and data hooks for scholarships (design p.10). Same idea as lib/catalog.ts:
 * the filters live in the URL, so a filtered list can be shared as a link.
 */
import { keepPreviousData, useQuery } from '@tanstack/react-query'

import { api } from './api'
import type { ScholarshipSummary } from './catalog'
import type { JlptLevel, Page } from './types'

export const PROVIDER_TYPES = ['government', 'private_foundation', 'local_government', 'school'] as const
export type ProviderType = (typeof PROVIDER_TYPES)[number]

export const ELIGIBILITY_FLAGS = ['language_school_ok', 'apply_before_entry', 'can_combine'] as const
export type EligibilityFlag = (typeof ELIGIBILITY_FLAGS)[number]

/** Choices in the "Minimum amount / month" menu (yen). */
export const AMOUNT_STEPS = [20_000, 30_000, 50_000, 100_000]

export const SCHOLARSHIP_SORTS = ['deadline', 'amount', 'name'] as const

export interface ScholarshipCard extends ScholarshipSummary {
  provider_ja: string
  provider_en: string | null
  language_school_ok: boolean
  apply_before_entry: boolean
  can_combine: boolean
  jlpt_min_level: JlptLevel | null
  tags_en: string[]
  tags_ja: string[]
  application_start: string | null
  last_verified_at: string | null
  source_url: string | null
}

export interface ScholarshipDetail extends ScholarshipCard {
  description_ja: string | null
  description_en: string | null
  url: string | null
  schools: { id: number; slug: string; type: string; name_ja: string; name_en: string | null; prefecture: string }[]
}

export interface ScholarshipFilters {
  q: string
  provider_type: string // one tab at a time ('' = All)
  language_school_ok: boolean
  apply_before_entry: boolean
  can_combine: boolean
  amount_min: string
  school: string
  sort: string
  page: number
}

export function scholarshipFiltersToQuery(f: ScholarshipFilters): string {
  const params = new URLSearchParams()
  if (f.q.trim()) params.set('q', f.q.trim())
  if (f.provider_type) params.set('provider_type', f.provider_type)
  for (const flag of ELIGIBILITY_FLAGS) if (f[flag]) params.set(flag, 'true')
  if (f.amount_min) params.set('amount_min', f.amount_min)
  if (f.school) params.set('school', f.school)
  if (f.sort && f.sort !== 'deadline') params.set('sort', f.sort)
  if (f.page > 1) params.set('page', String(f.page))
  return params.toString()
}

export function queryToScholarshipFilters(params: URLSearchParams): ScholarshipFilters {
  const provider = params.get('provider_type') ?? ''
  const sort = params.get('sort') ?? 'deadline'
  return {
    q: params.get('q') ?? '',
    provider_type: (PROVIDER_TYPES as readonly string[]).includes(provider) ? provider : '',
    language_school_ok: params.get('language_school_ok') === 'true',
    apply_before_entry: params.get('apply_before_entry') === 'true',
    can_combine: params.get('can_combine') === 'true',
    amount_min: params.get('amount_min') ?? '',
    school: params.get('school') ?? '',
    sort: (SCHOLARSHIP_SORTS as readonly string[]).includes(sort) ? sort : 'deadline',
    page: Math.max(1, Number(params.get('page')) || 1),
  }
}

export const SCHOLARSHIPS_PER_PAGE = 20

export function useScholarshipSearch(filters: ScholarshipFilters) {
  const query = scholarshipFiltersToQuery(filters)
  return useQuery({
    queryKey: ['scholarships', query],
    queryFn: ({ signal }) =>
      api.get<Page<ScholarshipCard>>(
        `/scholarships?${query}${query ? '&' : ''}per_page=${SCHOLARSHIPS_PER_PAGE}`,
        signal,
      ),
    placeholderData: keepPreviousData,
  })
}

export function useScholarship(key: string) {
  return useQuery({
    queryKey: ['scholarship', key],
    queryFn: ({ signal }) =>
      api.get<ScholarshipDetail>(`/scholarships/${encodeURIComponent(key)}`, signal),
  })
}
