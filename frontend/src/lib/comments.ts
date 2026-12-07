/** Comments on school and major pages, and reporting them (step 3.4). */
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query'

import { api } from './api'
import type { Page } from './types'

export type CommentTarget = 'school' | 'major'

export interface Comment {
  id: number
  body: string
  created_at: string
  /** null when the author deleted their account */
  author_name: string | null
  is_mine: boolean
  reported: boolean
}

export const COMMENT_MAX = 1000
export const REPORT_MAX = 500
const PER_PAGE = 10

const path = (target: CommentTarget, id: number) => `/${target === 'school' ? 'schools' : 'majors'}/${id}/comments`
const key = (target: CommentTarget, id: number) => ['comments', target, id]

/** Newest first, 10 at a time ("Show more" loads the next 10). */
export function useComments(target: CommentTarget, id: number) {
  return useInfiniteQuery({
    queryKey: key(target, id),
    queryFn: ({ pageParam, signal }) => api.get<Page<Comment>>(`${path(target, id)}?page=${pageParam}&per_page=${PER_PAGE}`, signal),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.page * last.per_page < last.total ? last.page + 1 : undefined),
  })
}

export function useCommentActions(target: CommentTarget, id: number) {
  const queryClient = useQueryClient()
  const refresh = () => queryClient.invalidateQueries({ queryKey: key(target, id) })
  return {
    post: useMutation({
      mutationFn: (body: string) => api.post<Comment>(path(target, id), { body }),
      onSuccess: refresh,
    }),
    remove: useMutation({
      mutationFn: (commentId: number) => api.delete(`/comments/${commentId}`),
      onSuccess: refresh,
    }),
    report: useMutation({
      mutationFn: ({ commentId, reason }: { commentId: number; reason: string }) =>
        api.post(`/comments/${commentId}/report`, { reason }),
      onSuccess: refresh,
    }),
  }
}
