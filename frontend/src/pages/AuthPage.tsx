import { Check } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { LanguageSwitch } from '@/components/layout/LanguageSwitch'
import { Logo } from '@/components/layout/Logo'

const POINTS = ['save', 'compare', 'remind', 'words'] as const

/**
 * Sign in / sign up page (design p.14): navy panel on the left, form on the right.
 * No header or footer here, like the design. The forms come in step 1.2.
 */
export function AuthPage({ mode }: { mode: 'signIn' | 'signUp' }) {
  const { t } = useTranslation()

  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <section className="hidden flex-col bg-navy-900 p-10 text-white lg:flex">
        <Logo tone="dark" />
        <div className="my-auto">
          <h2 className="text-4xl leading-tight">{t('authPanel.title')}</h2>
          <ul className="mt-6 space-y-3">
            {POINTS.map((point) => (
              <li key={point} className="flex items-center gap-3 text-white/90">
                <span className="grid size-6 place-items-center rounded-md bg-coral-500">
                  <Check className="size-4" aria-hidden="true" />
                </span>
                {t(`authPanel.${point}`)}
              </li>
            ))}
          </ul>
        </div>
        <p className="text-sm text-white/60">留学生のための進学・日本語ガイド</p>
      </section>

      <section className="flex flex-col bg-page p-6 sm:p-10">
        <div className="flex items-center justify-between lg:justify-end">
          <span className="lg:hidden">
            <Logo />
          </span>
          <LanguageSwitch />
        </div>
        <div className="mx-auto my-auto w-full max-w-md py-10">
          <h1 className="text-3xl">{t(`pages.${mode}.title`)}</h1>
          <p className="mt-2 text-muted">{t(`pages.${mode}.subtitle`)}</p>
          <div className="card mt-8 p-6 text-sm text-muted">
            {t('placeholder.comingInStep', { step: '1.2' })}
          </div>
          <Link to="/" className="mt-6 block text-center text-sm font-medium text-muted hover:text-ink">
            {t('authPanel.continueAsGuest')} →
          </Link>
        </div>
      </section>
    </div>
  )
}
