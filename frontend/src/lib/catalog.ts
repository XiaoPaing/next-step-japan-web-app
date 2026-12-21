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
  /** true: EJU needed · false: a route without EJU exists · null: not known yet */
  eju_required: boolean | null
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

// ---------- School and major detail (design p.7) ----------

export interface Campus {
  id: number
  name_ja: string
  name_en: string | null
  prefecture: string | null
  city_ja: string | null
  city_en: string | null
}

export interface MajorSummary {
  id: number
  code: string
  faculty_ja: string | null
  faculty_en: string | null
  name_ja: string
  name_en: string | null
  field: string
  degree: string | null
  duration_years: number | null
  capacity: number | null
  capacity_whole_faculty: boolean
  intl_quota: number | null
  /** 若干名: "a few" places, no number. */
  intl_quota_few: boolean
  intl_quota_whole_faculty: boolean
  tuition_yearly: number | null
  entrance_fee: number | null
  campus: Campus | null
  last_verified_at: string | null
  source_url: string | null
}

export interface OpenCampusEvent {
  id: number
  title_ja: string
  title_en: string | null
  start_at: string
  end_at: string | null
  place_ja: string | null
  place_en: string | null
  is_online: boolean
  for_international: boolean
  reservation_url: string | null
  last_verified_at: string | null
  source_url: string | null
}

export type AmountType = 'monthly' | 'yearly' | 'one_time' | 'tuition_reduction'

export interface ScholarshipSummary {
  id: number
  slug: string
  name_ja: string
  name_en: string | null
  provider_type: string
  amount_type: AmountType
  amount: number | null
  reduction_rate: number | null
  period_ja: string | null
  period_en: string | null
  application_end: string | null
}

export interface SchoolDetail extends SchoolCard {
  website: string | null
  intl_student_page: string | null
  description_ja: string | null
  description_en: string | null
  photo_url: string | null
  photo_credit: string | null
  campuses: Campus[]
  majors: MajorSummary[]
  upcoming_events: OpenCampusEvent[]
  scholarships: ScholarshipSummary[]
}

export interface Admission {
  id: number
  year: number
  name_ja: string | null
  name_en: string | null
  exam_types: string[]
  eju_required: boolean
  eju_subjects: string[]
  jlpt_min_level: JlptLevel | null
  application_start: string | null
  application_end: string | null
  exam_date: string | null
  result_date: string | null
  last_verified_at: string | null
  source_url: string | null
}

export interface MajorDetail extends MajorSummary {
  /** An admin ticked "EJU required" on this major or its school */
  eju_required: boolean
  description_ja: string | null
  description_en: string | null
  school: Pick<SchoolCard, 'id' | 'slug' | 'type' | 'name_ja' | 'name_en' | 'prefecture'>
  admissions: Admission[]
}

export function useSchool(key: string) {
  return useQuery({
    queryKey: ['school', key],
    queryFn: ({ signal }) => api.get<SchoolDetail>(`/schools/${encodeURIComponent(key)}`, signal),
  })
}

export function useMajor(id: number | null) {
  return useQuery({
    queryKey: ['major', id],
    queryFn: ({ signal }) => api.get<MajorDetail>(`/majors/${id}`, signal),
    enabled: id !== null,
    placeholderData: keepPreviousData, // keep the old major visible while the next loads
  })
}
