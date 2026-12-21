/** Compare up to 3 schools or majors (HLD M3, design p.6 tray and p.9 table). */
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { useAuth } from '@/auth/useAuth'

import { api } from './api'
import type { SchoolCard } from './catalog'
import type { JlptLevel } from './types'

export type CompareType = 'school' | 'major'
export const COMPARE_MAX = 3

export type CompareLists = Record<CompareType, number[]>

export interface CompareItem {
  id: number
  name_ja: string
  name_en: string | null
  school: Pick<SchoolCard, 'id' | 'slug' | 'type' | 'name_ja' | 'name_en' | 'prefecture' | 'city_ja' | 'city_en' | 'ownership' | 'emblem_url'>
  tuition: number | null
  entrance_fee: number | null
  capacity?: number | null
  capacity_whole_faculty?: boolean
  intl_quota?: number | null
  intl_quota_few?: boolean
  intl_quota_whole_faculty?: boolean
  majors_count?: number
  exam_types: string[]
  jlpt_easiest: JlptLevel | null
  eju: 'required' | 'not_required' | 'some' | null
  next_deadline: string | null
  next_open_campus: { start_at: string; is_online: boolean } | null
  has_english_program?: boolean
  has_dormitory?: boolean
  last_verified_at: string | null
}

export interface CompareResult {
  type: CompareType
  items: CompareItem[]
  /** Picked earlier, but no longer published */
  missing: number[]
}

const LISTS = ['compare', 'lists'] as const

/** My selection: { school: [3, 8], major: [] }. Undefined for guests. */
export function useCompareLists() {
  const { status } = useAuth()
  return useQuery({
    queryKey: LISTS,
    queryFn: ({ signal }) => api.get<CompareLists>('/compare/lists', signal),
    enabled: status === 'signedIn',
    staleTime: 5 * 60_000,
  })
}

/** Save a new selection. The tray changes at once; if the server says no, it changes back. */
export function useSaveCompare() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ type, ids }: { type: CompareType; ids: number[] }) =>
      api.put<CompareLists>(`/compare/lists/${type}`, { target_ids: ids }),
    onMutate: async ({ type, ids }) => {
      await queryClient.cancelQueries({ queryKey: LISTS })
      const before = queryClient.getQueryData<CompareLists>(LISTS)
      queryClient.setQueryData<CompareLists>(LISTS, (lists = { school: [], major: [] }) => ({ ...lists, [type]: ids }))
      return { before }
    },
    onError: (_error, _vars, context) => queryClient.setQueryData(LISTS, context?.before),
    onSettled: () => queryClient.invalidateQueries({ queryKey: LISTS }),
  })
}

/** The comparison table for these ids (also gives the names for the tray). */
export function useCompare(type: CompareType, ids: number[]) {
  const { status } = useAuth()
  return useQuery({
    queryKey: ['compare', 'table', type, ids.join(',')],
    queryFn: ({ signal }) => api.get<CompareResult>(`/compare?type=${type}&ids=${ids.join(',')}`, signal),
    enabled: status === 'signedIn' && ids.length > 0,
    placeholderData: keepPreviousData,
  })
}
