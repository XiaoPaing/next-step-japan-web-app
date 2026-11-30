import { useMutation } from '@tanstack/react-query'
import { MailWarning } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { useAuth } from '@/auth/useAuth'
import { api } from '@/lib/api'
import { errorMessage } from '@/lib/errors'

/** Thin bar under the header until the signed-in user confirms their email. */
export function VerifyEmailBanner() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const resend = useMutation({ mutationFn: () => api.post('/auth/resend-verification') })

  if (!user || user.email_verified) return null

  return (
    <div className="border-b border-coral-100 bg-coral-50">
      <div className="container-page flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5 text-sm">
        <MailWarning className="size-4 shrink-0 text-coral-600" aria-hidden="true" />
        <span>{t('verifyBanner.text', { email: user.email })}</span>
        {resend.isSuccess ? (
          <span role="status" className="font-semibold">
            {t('verifyBanner.sent')}
          </span>
        ) : resend.isError ? (
          <span role="alert" className="font-semibold text-coral-600">
            {errorMessage(resend.error, t)}
          </span>
        ) : (
          <button
            type="button"
            onClick={() => resend.mutate()}
            disabled={resend.isPending}
            className="font-semibold text-brand-600 hover:underline disabled:opacity-50"
          >
            {t('verifyBanner.resend')}
          </button>
        )}
      </div>
    </div>
  )
}
