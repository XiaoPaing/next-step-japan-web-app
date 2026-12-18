import { useMutation } from '@tanstack/react-query'
import { type FormEvent, useState } from 'react'
import { Trans, useTranslation } from 'react-i18next'
import { Link, Navigate, useNavigate } from 'react-router'

import { useAuth } from '@/auth/useAuth'
import { Alert } from '@/components/form/Alert'
import { PasswordField } from '@/components/form/PasswordField'
import { TextField } from '@/components/form/TextField'
import { currentLanguage, type Language } from '@/i18n'
import { errorMessage, fieldErrors } from '@/lib/errors'

import { AuthTabs, GuestLink } from './AuthParts'
import { cleanEmail, EMAIL_INPUT, EMAIL_PATTERN, MIN_PASSWORD, useNextPath } from './authUtils'

/** Sign-up form (design p.14). */
export function SignUpPage() {
  const { t } = useTranslation()
  const auth = useAuth()
  const navigate = useNavigate()
  const next = useNextPath()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [lang, setLang] = useState<Language>(currentLanguage())
  const [agree, setAgree] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})

  const mutation = useMutation({
    mutationFn: () =>
      auth.signUp({
        display_name: name.trim(),
        email: cleanEmail(email),
        password,
        preferred_lang: lang,
        agree_privacy: agree,
      }),
    onSuccess: () => navigate(next, { replace: true }),
    onError: (error) => setErrors(fieldErrors(error, t, currentLanguage())),
  })

  if (auth.status === 'signedIn' && !mutation.isPending) return <Navigate to={next} replace />

  function submit(event: FormEvent) {
    event.preventDefault()
    const found: Record<string, string> = {}
    if (!name.trim()) found.display_name = t('form.required')
    if (!EMAIL_PATTERN.test(cleanEmail(email))) found.email = t('form.emailInvalid')
    if (password.length < MIN_PASSWORD) found.password = t('form.passwordTooShort')
    if (!agree) found.agree_privacy = t('form.mustAgree')
    setErrors(found)
    if (Object.keys(found).length === 0) mutation.mutate()
  }

  // A 422 is shown next to each field; other errors (e.g. email taken) at the top.
  const showTopError =
    mutation.isError && Object.keys(fieldErrors(mutation.error, t, currentLanguage())).length === 0

  return (
    <>
      <AuthTabs />
      <h1 className="text-3xl">{t('pages.signUp.title')}</h1>
      <p className="mt-2 text-muted">{t('pages.signUp.subtitle')}</p>

      <form onSubmit={submit} noValidate className="mt-8 space-y-5">
        {showTopError && <Alert tone="error">{errorMessage(mutation.error, t)}</Alert>}
        <TextField
          label={t('form.displayName')}
          autoComplete="nickname"
          placeholder={t('form.displayNamePlaceholder')}
          maxLength={50}
          value={name}
          onChange={(e) => setName(e.target.value)}
          error={errors.display_name}
        />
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
        <PasswordField
          label={t('form.password')}
          autoComplete="new-password"
          placeholder={t('form.passwordPlaceholder')}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={errors.password}
        />

        <fieldset>
          <legend className="mb-1.5 block text-sm font-semibold">{t('form.preferredLanguage')}</legend>
          <div className="grid grid-cols-2 gap-3">
            {(['en', 'ja'] as const).map((value) => (
              <label
                key={value}
                className={
                  'cursor-pointer rounded-xl border-2 py-3 text-center font-semibold transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand-500 ' +
                  (lang === value
                    ? 'border-brand-600 bg-brand-50 text-brand-600'
                    : 'border-line bg-white text-ink hover:border-brand-200')
                }
              >
                <input
                  type="radio"
                  name="preferred_lang"
                  value={value}
                  checked={lang === value}
                  onChange={() => setLang(value)}
                  className="sr-only"
                />
                {/* Each language's name in that language, marked so screen readers say it right */}
                <span lang={value}>{value === 'en' ? 'English' : '日本語'}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <div>
          <label className="flex items-center gap-3 text-sm">
            <input
              type="checkbox"
              checked={agree}
              onChange={(e) => setAgree(e.target.checked)}
              aria-invalid={errors.agree_privacy ? true : undefined}
              className="size-4 accent-brand-600"
            />
            <span>
              <Trans
                i18nKey="form.agree"
                components={{
                  link: (
                    <Link
                      to="/privacy"
                      target="_blank"
                      className="font-semibold text-brand-600 hover:underline"
                    />
                  ),
                }}
              />
            </span>
          </label>
          {errors.agree_privacy && (
            <p className="mt-1.5 text-sm text-coral-800">{errors.agree_privacy}</p>
          )}
        </div>

        <button type="submit" className="btn-primary w-full py-3 text-base" disabled={mutation.isPending}>
          {mutation.isPending ? t('form.working') : t('auth.createAccount')}
        </button>
      </form>
      <GuestLink />
    </>
  )
}
