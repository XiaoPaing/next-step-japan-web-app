/**
 * Types and data hooks for the public catalog (schools, majors, scholarships).
 * They match the backend schemas: see http://localhost:5001/api/docs
 */
import { keepPreviousData, useQuery } from '@tanstack/react-query'

import { api } from './api'
import type { JlptLevel, Page } from './types'

export type SchoolType = 'university' | 'junior_college' | 'vocational' | 'college'
export type Ownership = 'national' | 'public' | 'private'

export interface Prefecture {
  code: string
  name_en: string
  name_ja: string
  region: string
}

export interface Meta {
  prefectures: Prefecture[]
  regions: string[]
  fields: string[]
  school_types: SchoolType[]
  ownerships: Ownership[]
  exam_types: string[]
  provider_types: string[]
}

export interface SchoolCard {
  id: number
  slug: string
  type: SchoolType
  name_ja: string
  name_en: string | null
  ownership: Ownership
  prefecture: string
  city_ja: string | null
  city_en: string | null
  has_english_program: boolean
  has_dormitory: boolean
  emblem_url: string | null
  majors_count: number
  tuition_min: number | null
  next_deadline: string | null
  next_open_campus: string | null
  jlpt_easiest: JlptLevel | null
  eju_required: boolean
  last_verified_at: string | null
  source_url: string | null
}

/** The filters on the search page. They are also kept in the URL. */
export interface SchoolFilters {
  q: string
  type: string[]
  region: string[]
  prefecture: string[]
  field: string[]
  jlpt: string
  tuition_max: string
  no_eju: boolean
  sort: string
  page: number
}

export const SORTS = ['deadline', 'tuition', 'name'] as const

export function useMeta() {
  return useQuery({
    queryKey: ['meta'],
    queryFn: ({ signal }) => api.get<Meta>('/meta', signal),
    staleTime: Infinity, // these lists never change while the site is open
  })
}

/** Filters -> "?type=university&field=it&page=2" (empty filters are left out). */
export function filtersToQuery(filters: SchoolFilters): string {
  const params = new URLSearchParams()
  if (filters.q.trim()) params.set('q', filters.q.trim())
  for (const key of ['type', 'region', 'prefecture', 'field'] as const) {
    for (const value of filters[key]) params.append(key, value)
  }
  if (filters.jlpt) params.set('jlpt', filters.jlpt)
  if (filters.tuition_max) params.set('tuition_max', filters.tuition_max)
  if (filters.no_eju) params.set('no_eju', 'true')
  if (filters.sort && filters.sort !== 'deadline') params.set('sort', filters.sort)
  if (filters.page > 1) params.set('page', String(filters.page))
  return params.toString()
}

export function queryToFilters(params: URLSearchParams): SchoolFilters {
  const sort = params.get('sort') ?? 'deadline'
  return {
    q: params.get('q') ?? '',
    type: params.getAll('type'),
    region: params.getAll('region'),
    prefecture: params.getAll('prefecture'),
    field: params.getAll('field'),
    jlpt: params.get('jlpt') ?? '',
    tuition_max: params.get('tuition_max') ?? '',
    no_eju: params.get('no_eju') === 'true',
    sort: (SORTS as readonly string[]).includes(sort) ? sort : 'deadline',
    page: Math.max(1, Number(params.get('page')) || 1),
  }
}

export const PER_PAGE = 20

export function useSchoolSearch(filters: SchoolFilters) {
  const query = filtersToQuery(filters)
  return useQuery({
    queryKey: ['schools', query],
    queryFn: ({ signal }) =>
      api.get<Page<SchoolCard>>(`/schools?${query}${query ? '&' : ''}per_page=${PER_PAGE}`, signal),
    // Keep showing the old results while new ones load, so the list doesn't flash.
    placeholderData: keepPreviousData,
  })
}
