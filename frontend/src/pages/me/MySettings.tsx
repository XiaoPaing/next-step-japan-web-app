import { useMutation } from '@tanstack/react-query'
import { Loader2, TriangleAlert } from 'lucide-react'
import { type FormEvent, type ReactNode, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router'

import { useAuth } from '@/auth/useAuth'
import { Alert } from '@/components/form/Alert'
import { PasswordField } from '@/components/form/PasswordField'
import { TextField } from '@/components/form/TextField'
import i18n, { currentLanguage } from '@/i18n'
import { api } from '@/lib/api'
import { errorMessage, fieldErrors } from '@/lib/errors'
import { REMINDER_DAYS, useNotificationSettings, useUpdateNotificationSettings } from '@/lib/notifications'
import type { JlptLevel, Lang, User } from '@/lib/types'

// ---------- Reminders (/me/reminders) ----------

/** Which reminder emails to get (HLD M4). Every change is saved at once. */
export function MyReminders() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const settings = useNotificationSettings()
  const update = useUpdateNotificationSettings()
  const s = settings.data

  return (
    <section aria-labelledby="reminders">
      <h2 id="reminders" className="text-3xl">
        {t('myPage.reminders')}
      </h2>
      <p className="mt-2 text-muted">{t('reminders.intro')}</p>

      <div className="mt-6 space-y-4">
        {user && !user.email_verified && <Alert tone="error">{t('reminders.confirmFirst')}</Alert>}
        {settings.isError && <Alert tone="error">{errorMessage(settings.error, t)}</Alert>}
        {update.isError && <Alert tone="error">{errorMessage(update.error, t)}</Alert>}

        {!s ? (
          !settings.isError && <p className="py-10 text-center text-muted">{t('common.loading')}</p>
        ) : (
          <>
            <div className="card p-5">
              <Switch
                checked={s.email_enabled}
                onChange={(email_enabled) => update.mutate({ email_enabled })}
                label={t('reminders.emailEnabled')}
                hint={t('reminders.emailEnabledHint', { email: user?.email ?? '' })}
              />
            </div>

            {/* A disabled <fieldset> disables everything inside it. */}
            <fieldset disabled={!s.email_enabled} className="card space-y-6 p-5 disabled:opacity-60">
              <legend className="sr-only">{t('reminders.when')}</legend>
              <DayPicker
                legend={t('reminders.openCampus')}
                value={s.remind_open_campus_days}
                onChange={(days) => update.mutate({ remind_open_campus_days: days })}
              />
              <DayPicker
                legend={t('reminders.deadlines')}
                value={s.remind_deadline_days}
                onChange={(days) => update.mutate({ remind_deadline_days: days })}
              />
              <div className="border-t border-line pt-5">
                <Switch
                  checked={s.notify_data_change}
                  onChange={(notify_data_change) => update.mutate({ notify_data_change })}
                  label={t('reminders.dataChange')}
                  hint={t('reminders.dataChangeHint')}
                />
              </div>
            </fieldset>

            <p className="text-sm text-muted" aria-live="polite">
              {update.isPending ? t('reminders.saving') : update.isSuccess ? t('reminders.saved') : t('reminders.sendTime')}
            </p>
          </>
        )}
      </div>
    </section>
  )
}

/** A checkbox that looks like an on/off switch (role="switch" so screen readers say "on"/"off"). */
function Switch({ checked, onChange, label, hint }: { checked: boolean; onChange: (on: boolean) => void; label: string; hint?: string }) {
  const id = useId()
  return (
    <div className="flex items-start justify-between gap-4">
      <div>
        <label htmlFor={id} className="font-bold">
          {label}
        </label>
        {hint && (
          <p id={`${id}-hint`} className="mt-0.5 text-sm text-muted">
            {hint}
          </p>
        )}
      </div>
      <input
        id={id}
        type="checkbox"
        role="switch"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        aria-describedby={hint ? `${id}-hint` : undefined}
        className="relative mt-1 h-6 w-11 shrink-0 cursor-pointer appearance-none rounded-full bg-line transition-colors before:absolute before:left-0.5 before:top-0.5 before:size-5 before:rounded-full before:bg-white before:shadow before:transition-transform checked:bg-brand-600 checked:before:translate-x-5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 disabled:cursor-not-allowed"
      />
    </div>
  )
}

function DayPicker({ legend, value, onChange }: { legend: string; value: number[]; onChange: (days: number[]) => void }) {
  const { t } = useTranslation()
  const toggle = (day: number) =>
    onChange(value.includes(day) ? value.filter((d) => d !== day) : [...value, day].sort((a, b) => b - a))
  return (
    <fieldset>
      <legend className="font-bold">{legend}</legend>
      <div className="mt-3 flex flex-wrap gap-2">
        {REMINDER_DAYS.map((day) => (
          <label
            key={day}
            className="chip cursor-pointer border border-line bg-white px-3 py-1.5 has-checked:border-brand-600 has-checked:bg-brand-50 has-checked:text-brand-700 has-focus-visible:ring-2 has-focus-visible:ring-brand-300"
          >
            <input type="checkbox" className="sr-only" checked={value.includes(day)} onChange={() => toggle(day)} />
            {t('reminders.daysBefore', { count: day })}
          </label>
        ))}
      </div>
      {value.length === 0 && <p className="mt-2 text-sm text-muted">{t('reminders.none')}</p>}
    </fieldset>
  )
}

// ---------- Account (/me/account) ----------

const JLPT: JlptLevel[] = ['N5', 'N4', 'N3', 'N2', 'N1']

export function MyAccount() {
  const { t } = useTranslation()
  const { user } = useAuth()
  if (!user) return null
  return (
    <section aria-labelledby="account" className="space-y-6">
      <h2 id="account" className="text-3xl">
        {t('myPage.account')}
      </h2>
      {/* key: start again from the saved values after the user changes */}
      <ProfileForm key={user.id} user={user} />
      <Card title={t('account.signInTitle')}>
        <p className="text-sm">
          {t('account.email')}: <strong>{user.email}</strong>
        </p>
        <p className="mt-2 text-sm text-muted">
          {t('account.passwordHint')}{' '}
          <Link to="/forgot-password" className="font-semibold text-brand-600 hover:underline">
            {t('auth.forgotPassword')}
          </Link>
        </p>
      </Card>
      <DeleteAccount />
    </section>
  )
}

function Card({ title, children, danger = false }: { title: string; children: ReactNode; danger?: boolean }) {
  const id = useId()
  return (
    <div className={`card p-5 ${danger ? 'border-coral-500/50' : ''}`} role="group" aria-labelledby={id}>
      <h3 id={id} className={`text-lg ${danger ? 'text-coral-600' : ''}`}>
        {title}
      </h3>
      <div className="mt-3">{children}</div>
    </div>
  )
}

const selectClass =
  'w-full rounded-xl border border-line bg-white px-4 py-3 text-base outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100'

function ProfileForm({ user }: { user: User }) {
  const { t } = useTranslation()
  const { setUser } = useAuth()
  const [name, setName] = useState(user.display_name)
  const [lang, setLang] = useState<Lang>(user.preferred_lang)
  const [jlpt, setJlpt] = useState<JlptLevel | ''>(user.jlpt_level ?? '')

  const save = useMutation({
    mutationFn: () =>
      api.patch<User>('/me', { display_name: name.trim(), preferred_lang: lang, jlpt_level: jlpt || null }),
    onSuccess: (saved) => {
      setUser(saved)
      if (i18n.resolvedLanguage !== saved.preferred_lang) void i18n.changeLanguage(saved.preferred_lang)
    },
  })
  const errors = fieldErrors(save.error, t, currentLanguage())

  function submit(e: FormEvent) {
    e.preventDefault()
    save.mutate()
  }

  return (
    <Card title={t('account.profile')}>
      <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2" noValidate>
        <TextField
          className="sm:col-span-2"
          label={t('form.displayName')}
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={50}
          required
          error={errors.display_name}
        />
        <div>
          <label htmlFor="pref-lang" className="mb-1.5 block text-sm font-semibold">
            {t('account.language')}
          </label>
          <select id="pref-lang" className={selectClass} value={lang} onChange={(e) => setLang(e.target.value as Lang)}>
            <option value="en">English</option>
            <option value="ja">日本語</option>
          </select>
        </div>
        <div>
          <label htmlFor="jlpt" className="mb-1.5 block text-sm font-semibold">
            {t('account.jlpt')}
          </label>
          <select id="jlpt" className={selectClass} value={jlpt} onChange={(e) => setJlpt(e.target.value as JlptLevel | '')}>
            <option value="">{t('account.jlptNone')}</option>
            {JLPT.map((level) => (
              <option key={level} value={level}>
                {level}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
          <button type="submit" className="btn-primary" disabled={save.isPending || !name.trim()}>
            {save.isPending && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
            {t('account.save')}
          </button>
          <span aria-live="polite" className="text-sm">
            {save.isSuccess && <span className="text-brand-700">{t('account.saved')}</span>}
            {save.isError && Object.keys(errors).length === 0 && (
              <span className="text-coral-600">{errorMessage(save.error, t)}</span>
            )}
          </span>
        </div>
      </form>
    </Card>
  )
}

/** HLD §10: users can delete their account. Asks for the password, so nobody does it by accident. */
function DeleteAccount() {
  const { t } = useTranslation()
  const { signOut } = useAuth()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [password, setPassword] = useState('')

  const remove = useMutation({
    mutationFn: () => api.delete<void>('/me', { password }),
    onSuccess: async () => {
      // Leave My page first: signing out while still on it would send us to "sign in".
      await navigate('/', { replace: true })
      await signOut() // the account is gone; forget it in this browser too
    },
  })

  return (
    <Card title={t('account.deleteTitle')} danger>
      <p className="text-sm">{t('account.deleteExplain')}</p>
      {!open ? (
        <button type="button" className="btn-outline mt-4 border-coral-500 text-coral-600" onClick={() => setOpen(true)}>
          {t('account.deleteButton')}
        </button>
      ) : (
        <form
          className="mt-4 space-y-4"
          onSubmit={(e) => {
            e.preventDefault()
            remove.mutate()
          }}
        >
          <p className="flex items-start gap-2 text-sm font-semibold text-coral-600">
            <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" /> {t('account.deleteWarning')}
          </p>
          <PasswordField
            label={t('account.confirmPassword')}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            error={remove.isError ? errorMessage(remove.error, t) : undefined}
          />
          <div className="flex flex-wrap gap-3">
            <button type="submit" className="btn bg-coral-600 text-white hover:bg-coral-500" disabled={!password || remove.isPending}>
              {remove.isPending && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
              {t('account.deleteConfirm')}
            </button>
            <button
              type="button"
              className="btn-outline"
              onClick={() => {
                setOpen(false)
                setPassword('')
                remove.reset()
              }}
            >
              {t('common.cancel')}
            </button>
          </div>
        </form>
      )}
    </Card>
  )
}
