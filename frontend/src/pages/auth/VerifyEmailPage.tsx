import { useQuery } from '@tanstack/react-query'
import { Loader2 } from 'lucide-react'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router'

import { useAuth } from '@/auth/useAuth'
import { Alert } from '@/components/form/Alert'
import { api } from '@/lib/api'
import { errorMessage } from '@/lib/errors'
import type { Message } from '@/lib/types'

/** Opened from the confirmation email: /verify-email?token=... */
export function VerifyEmailPage() {
  const { t } = useTranslation()
  const [params] = useSearchParams()
  const token = params.get('token') ?? ''
  const { user, setUser } = useAuth()

  // useQuery (not a button) because it should run once, by itself, when the page opens.
  const verify = useQuery({
    queryKey: ['verify-email', token],
    queryFn: () => api.post<Message>('/auth/verify-email', { token }),
    enabled: Boolean(token),
    retry: false,
    staleTime: Infinity,
  })

  // If this browser is signed in, update the user so the "confirm your email" bar disappears.
  useEffect(() => {
    if (verify.isSuccess && user && !user.email_verified) setUser({ ...user, email_verified: true })
  }, [verify.isSuccess, user, setUser])

  return (
    <>
      <h1 className="text-3xl">{t('pages.verifyEmail.title')}</h1>
      <div className="mt-8 space-y-6">
        {!token ? (
          <Alert tone="error">{t('errors.link_invalid')}</Alert>
        ) : verify.isPending ? (
          <p className="flex items-center gap-3 text-muted">
            <Loader2 className="size-5 animate-spin" aria-hidden="true" />
            {t('auth.verifying')}
          </p>
        ) : verify.isSuccess ? (
          <Alert tone="success">{t('auth.emailConfirmed')}</Alert>
        ) : (
          <Alert tone="error">{errorMessage(verify.error, t)}</Alert>
        )}
        <Link to="/" className="btn-primary w-full py-3 text-base">
          {t('notFound.backHome')}
        </Link>
      </div>
    </>
  )
}
