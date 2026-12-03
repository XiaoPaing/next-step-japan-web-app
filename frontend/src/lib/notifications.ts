import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { api } from '@/lib/api'

/** Reminder email settings (step 2.4). Days are "days before", e.g. [7, 1]. */
export interface NotificationSettings {
  email_enabled: boolean
  remind_open_campus_days: number[]
  remind_deadline_days: number[]
  notify_data_change: boolean
}

/** The choices the API accepts (app/notifications.py ALLOWED_DAYS). */
export const REMINDER_DAYS = [30, 14, 7, 3, 1] as const

const KEY = ['me', 'notifications']

export function useNotificationSettings() {
  return useQuery({ queryKey: KEY, queryFn: ({ signal }) => api.get<NotificationSettings>('/me/notifications', signal) })
}

/** Save one change at a time. The screen updates at once and goes back if saving fails. */
export function useUpdateNotificationSettings() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (change: Partial<NotificationSettings>) => api.patch<NotificationSettings>('/me/notifications', change),
    onMutate: async (change) => {
      await queryClient.cancelQueries({ queryKey: KEY })
      const before = queryClient.getQueryData<NotificationSettings>(KEY)
      if (before) queryClient.setQueryData(KEY, { ...before, ...change })
      return { before }
    },
    onError: (_error, _change, context) => {
      if (context?.before) queryClient.setQueryData(KEY, context.before)
    },
    onSuccess: (saved) => queryClient.setQueryData(KEY, saved),
  })
}
