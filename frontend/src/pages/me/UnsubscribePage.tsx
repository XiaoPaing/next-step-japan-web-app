import { useMutation } from '@tanstack/react-query'
import { Loader2, MailX } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router'

import { Alert } from '@/components/form/Alert'
import { api } from '@/lib/api'
import { errorMessage } from '@/lib/errors'

/**
 * Opened from "Stop all NxtStep emails" in a reminder email: /unsubscribe?token=...
 *
 * It waits for a click instead of unsubscribing when the page opens, because
 * some email security scanners open every link in an email by themselves.
 * Works without signing in: the token says who it is.
 */
export function UnsubscribePage() {
  const { t } = useTranslation()
  const [params] = useSearchParams()
  const token = params.get('token') ?? ''
  const stop = useMutation({
    mutationFn: () => api.post<{ email_enabled: boolean }>(`/notifications/unsubscribe?token=${encodeURIComponent(token)}`),
  })

  return (
    <div className="container-page max-w-xl py-12">
      <div className="card p-8 text-center">
        <MailX className="mx-auto size-12 text-brand-600" aria-hidden="true" />
        <h1 className="mt-4 text-3xl">{t('unsubscribe.title')}</h1>

        <div className="mt-6 space-y-5 text-left">
          {!token ? (
            <Alert tone="error">{t('errors.link_invalid')}</Alert>
          ) : stop.isSuccess ? (
            <>
              <Alert tone="success">{t('unsubscribe.done')}</Alert>
              <p className="text-sm text-muted">
                {t('unsubscribe.changeMind')}{' '}
                <Link to="/me/reminders" className="font-semibold text-brand-600 hover:underline">
                  {t('myPage.reminders')}
                </Link>
              </p>
            </>
          ) : (
            <>
              <p>{t('unsubscribe.explain')}</p>
              {stop.isError && <Alert tone="error">{errorMessage(stop.error, t)}</Alert>}
              <button type="button" className="btn-primary w-full py-3 text-base" onClick={() => stop.mutate()} disabled={stop.isPending}>
                {stop.isPending && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
                {t('unsubscribe.button')}
              </button>
            </>
          )}
          <Link to="/" className="block text-center text-sm font-semibold text-brand-600 hover:underline">
            {t('notFound.backHome')}
          </Link>
        </div>
      </div>
    </div>
  )
}
