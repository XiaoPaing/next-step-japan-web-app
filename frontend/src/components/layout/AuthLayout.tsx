import { Check } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Outlet } from 'react-router'

import { LanguageSwitch } from './LanguageSwitch'
import { Logo } from './Logo'

const POINTS = ['save', 'compare', 'remind', 'words'] as const

/**
 * Frame for sign in, sign up, forgot / reset password and verify email (design p.14):
 * navy panel on the left (desktop only), the form on the right. No site header.
 */
export function AuthLayout() {
  const { t } = useTranslation()

  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <section className="relative hidden flex-col overflow-hidden bg-navy-900 p-10 text-white lg:flex">
        <Logo tone="dark" />
        <div className="relative z-10 my-auto">
          <h2 className="max-w-md text-4xl leading-tight">{t('authPanel.title')}</h2>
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
        <p className="relative z-10 text-sm text-white/60">留学生のための進学・日本語ガイド</p>
        {/* Big faint "N↑" mark in the corner, like the design */}
        <svg
          viewBox="0 0 32 32"
          className="absolute -bottom-16 -right-16 size-96 text-white/5"
          aria-hidden="true"
        >
          <path
            d="M9.5 23V9.5L18 20V9.5M22.5 22.5V9.5M19 13l3.5-3.5L26 13"
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </section>

      <section className="flex flex-col bg-page p-6 sm:p-10">
        <div className="flex items-center justify-between lg:justify-end">
          <span className="lg:hidden">
            <Logo />
          </span>
          <LanguageSwitch />
        </div>
        <main id="main" className="mx-auto my-auto w-full max-w-md py-10">
          <Outlet />
        </main>
      </section>
    </div>
  )
}
