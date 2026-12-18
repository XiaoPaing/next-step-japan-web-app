import { useMutation } from '@tanstack/react-query'
import { type FormEvent, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, Navigate, useNavigate } from 'react-router'

import { useAuth } from '@/auth/useAuth'
import { Alert } from '@/components/form/Alert'
import { PasswordField } from '@/components/form/PasswordField'
import { TextField } from '@/components/form/TextField'
import { errorMessage } from '@/lib/errors'

import { AuthTabs, GuestLink } from './AuthParts'
import { cleanEmail, EMAIL_INPUT, EMAIL_PATTERN, useNextPath } from './authUtils'

export function SignInPage() {
  const { t } = useTranslation()
  const auth = useAuth()
  const navigate = useNavigate()
  const next = useNextPath()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})

  const mutation = useMutation({
    mutationFn: () => auth.signIn({ email: cleanEmail(email), password }),
    onSuccess: () => navigate(next, { replace: true }),
  })

  if (auth.status === 'signedIn' && !mutation.isPending) return <Navigate to={next} replace />

  function submit(event: FormEvent) {
    event.preventDefault()
    const found: Record<string, string> = {}
    if (!EMAIL_PATTERN.test(cleanEmail(email))) found.email = t('form.emailInvalid')
    if (!password) found.password = t('form.required')
    setErrors(found)
    if (Object.keys(found).length === 0) mutation.mutate()
  }

  return (
    <>
      <AuthTabs />
      <h1 className="text-3xl">{t('pages.signIn.title')}</h1>
      <p className="mt-2 text-muted">{t('pages.signIn.subtitle')}</p>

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
          error={errors.email}
        />
        <div>
          <PasswordField
            label={t('form.password')}
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={errors.password}
          />
          <Link
            to="/forgot-password"
            className="mt-2 inline-block text-sm font-medium text-brand-600 hover:underline"
          >
            {t('auth.forgotPassword')}
          </Link>
        </div>
        <button type="submit" className="btn-primary w-full py-3 text-base" disabled={mutation.isPending}>
          {mutation.isPending ? t('form.working') : t('auth.signIn')}
        </button>
      </form>
      <GuestLink />
    </>
  )
}
