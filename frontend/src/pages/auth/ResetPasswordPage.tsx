import { useMutation } from '@tanstack/react-query'
import { type FormEvent, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router'

import { Alert } from '@/components/form/Alert'
import { PasswordField } from '@/components/form/PasswordField'
import { api, ApiError } from '@/lib/api'
import { errorMessage } from '@/lib/errors'

import { MIN_PASSWORD } from './authUtils'

/** Opened from the reset email: /reset-password?token=... */
export function ResetPasswordPage() {
  const { t } = useTranslation()
  const [params] = useSearchParams()
  const token = params.get('token') ?? ''
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})

  const mutation = useMutation({
    mutationFn: () => api.post('/auth/password-reset/confirm', { token, password }),
  })

  function submit(event: FormEvent) {
    event.preventDefault()
    const found: Record<string, string> = {}
    if (password.length < MIN_PASSWORD) found.password = t('form.passwordTooShort')
    else if (password !== confirm) found.confirm = t('form.passwordsDontMatch')
    setErrors(found)
    if (Object.keys(found).length === 0) mutation.mutate()
  }

  // A bad, expired or used link can't be fixed on this page: offer a new one.
  const linkProblem =
    !token ||
    (mutation.error instanceof ApiError && mutation.error.code.startsWith('link_'))

  return (
    <>
      <h1 className="text-3xl">{t('pages.resetPassword.title')}</h1>
      <p className="mt-2 text-muted">{t('pages.resetPassword.subtitle')}</p>

      {mutation.isSuccess ? (
        <div className="mt-8 space-y-6">
          <Alert tone="success">{t('auth.passwordChanged')}</Alert>
          <Link to="/signin" className="btn-primary w-full py-3 text-base">
            {t('auth.signIn')}
          </Link>
        </div>
      ) : linkProblem ? (
        <div className="mt-8 space-y-6">
          <Alert tone="error">
            {token ? errorMessage(mutation.error, t) : t('errors.link_invalid')}
          </Alert>
          <Link to="/forgot-password" className="btn-primary w-full py-3 text-base">
            {t('auth.requestNewLink')}
          </Link>
        </div>
      ) : (
        <form onSubmit={submit} noValidate className="mt-8 space-y-5">
          {mutation.isError && <Alert tone="error">{errorMessage(mutation.error, t)}</Alert>}
          <PasswordField
            label={t('form.newPassword')}
            autoComplete="new-password"
            placeholder={t('form.passwordPlaceholder')}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={errors.password}
          />
          <PasswordField
            label={t('form.confirmPassword')}
            autoComplete="new-password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            error={errors.confirm}
          />
          <button type="submit" className="btn-primary w-full py-3 text-base" disabled={mutation.isPending}>
            {mutation.isPending ? t('form.working') : t('auth.setNewPassword')}
          </button>
        </form>
      )}
    </>
  )
}
