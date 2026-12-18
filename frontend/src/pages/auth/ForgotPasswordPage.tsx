import { useMutation } from '@tanstack/react-query'
import { type FormEvent, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { Alert } from '@/components/form/Alert'
import { TextField } from '@/components/form/TextField'
import { api } from '@/lib/api'
import { errorMessage } from '@/lib/errors'

import { cleanEmail, EMAIL_INPUT, EMAIL_PATTERN } from './authUtils'

/** "Forgot password?": we email a reset link. */
export function ForgotPasswordPage() {
  const { t } = useTranslation()
  const [email, setEmail] = useState('')
  const [error, setError] = useState<string>()

  const mutation = useMutation({
    mutationFn: () => api.post('/auth/password-reset', { email: cleanEmail(email) }),
  })

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!EMAIL_PATTERN.test(cleanEmail(email))) return setError(t('form.emailInvalid'))
    setError(undefined)
    mutation.mutate()
  }

  return (
    <>
      <h1 className="text-3xl">{t('pages.forgotPassword.title')}</h1>
      <p className="mt-2 text-muted">{t('pages.forgotPassword.subtitle')}</p>

      {mutation.isSuccess ? (
        <div className="mt-8">
          {/* Same message whether or not the email has an account (privacy). */}
          <Alert tone="success">{t('auth.resetSent')}</Alert>
        </div>
      ) : (
        <form onSubmit={submit} noValidate className="mt-8 space-y-5">
          {mutation.isError && <Alert tone="error">{errorMessage(mutation.error, t)}</Alert>}
          <TextField
            label={t('form.email')}
            type="email"
            {...EMAIL_INPUT}
            autoComplete="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            error={error}
          />
          <button type="submit" className="btn-primary w-full py-3 text-base" disabled={mutation.isPending}>
            {mutation.isPending ? t('form.working') : t('auth.sendResetLink')}
          </button>
        </form>
      )}
      <Link to="/signin" className="mt-6 block text-center text-sm font-medium text-brand-600 hover:underline">
        ← {t('auth.backToSignIn')}
      </Link>
    </>
  )
}
