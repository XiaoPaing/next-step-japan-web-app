/** Favorites (HLD M4): the heart buttons and My page. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { useAuth } from '@/auth/useAuth'

import { api } from './api'
import type { ScholarshipSummary, SchoolCard } from './catalog'

export type FavoriteType = 'school' | 'major' | 'scholarship' | 'event'
export const FAVORITE_TYPES: FavoriteType[] = ['school', 'major', 'scholarship', 'event']

export interface FavoriteKey {
  id: number
  target_type: FavoriteType
  target_id: number
}

type SchoolRef = Pick<SchoolCard, 'id' | 'slug' | 'type' | 'name_ja' | 'name_en' | 'prefecture'>

/** A short summary of the favorited thing; only the fields for its type are set. */
export interface FavoriteItem {
  name_ja: string
  name_en: string | null
  school?: SchoolRef
  city_ja?: string | null
  city_en?: string | null
  slug?: string
  provider_ja?: string
  provider_en?: string | null
  provider_type?: string
  amount_type?: ScholarshipSummary['amount_type']
  amount?: number | null
  reduction_rate?: number | null
  next_open_campus?: string | null
  next_deadline?: string | null
  start_at?: string
  end_at?: string | null
  is_online?: boolean
}

export interface Favorite extends FavoriteKey {
  created_at: string
  /** null when it is no longer published */
  item: FavoriteItem | null
}

const IDS = ['favorites', 'ids'] as const
const LIST = ['favorites', 'list'] as const

/** Everything I favorited, as "school:12" -> favorite id. Empty for guests. */
export function useFavoriteIds() {
  const { status } = useAuth()
  return useQuery({
    queryKey: IDS,
    queryFn: ({ signal }) => api.get<FavoriteKey[]>('/favorites/ids', signal),
    enabled: status === 'signedIn',
    staleTime: 5 * 60_000,
    select: (keys) => new Map(keys.map((k) => [`${k.target_type}:${k.target_id}`, k.id])),
  })
}

export function useFavorites() {
  const { status } = useAuth()
  return useQuery({
    queryKey: LIST,
    queryFn: ({ signal }) => api.get<Favorite[]>('/favorites', signal),
    enabled: status === 'signedIn',
  })
}

/**
 * Add or remove a favorite. The heart changes at once (an "optimistic update");
 * if the server says no, it changes back.
 */
export function useToggleFavorite() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ type, id, favoriteId }: { type: FavoriteType; id: number; favoriteId?: number }) => {
      if (favoriteId) await api.delete(`/favorites/${favoriteId}`)
      else await api.post('/favorites', { target_type: type, target_id: id })
    },
    onMutate: async ({ type, id, favoriteId }) => {
      await queryClient.cancelQueries({ queryKey: ['favorites'] })
      const before = queryClient.getQueryData<FavoriteKey[]>(IDS)
      const beforeList = queryClient.getQueryData<Favorite[]>(LIST)
      // On My page the row disappears at once, too.
      if (favoriteId) queryClient.setQueryData<Favorite[]>(LIST, (list) => list?.filter((f) => f.id !== favoriteId))
      queryClient.setQueryData<FavoriteKey[]>(IDS, (keys = []) =>
        favoriteId
          ? keys.filter((k) => k.id !== favoriteId)
          : [...keys, { id: -Date.now(), target_type: type, target_id: id }], // real id comes from the refetch
      )
      return { before, beforeList }
    },
    onError: (_error, _vars, context) => {
      queryClient.setQueryData(IDS, context?.before)
      queryClient.setQueryData(LIST, context?.beforeList)
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['favorites'] }),
  })
}
