import { Menu, X } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, NavLink, Outlet, useLocation } from 'react-router'

import { useAuth } from '@/auth/useAuth'
import { useAdminSummary } from '@/lib/admin'

import { LanguageSwitch } from './LanguageSwitch'
import { LogoMark } from './Logo'
import { SkipLink } from './SkipLink'

interface Item {
  to: string
  labelKey: string
  end?: boolean
  badge?: number
  /** Built in a later step: shown, but not clickable yet. */
  step?: string
}

/**
 * Frame for the admin area (design p.15–16): dark sidebar + content.
 * On phones the sidebar opens from a menu button.
 */
export function AdminLayout() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const summary = useAdminSummary()
  const { pathname } = useLocation()
  const [openedOn, setOpenedOn] = useState<string | null>(null)
  const menuOpen = openedOn === pathname

  const items: Item[] = [
    { to: '/admin', labelKey: 'admin.nav.dashboard', end: true },
    { to: '/admin/schools', labelKey: 'admin.nav.schools', badge: summary.data?.draft_schools },
    { to: '/admin/scholarships', labelKey: 'admin.nav.scholarships', badge: summary.data?.draft_scholarships },
    { to: '/admin/review', labelKey: 'admin.nav.review', badge: summary.data?.pending_proposals },
    { to: '/admin/import', labelKey: 'admin.nav.import' },
    { to: '/admin/hot-topics', labelKey: 'admin.nav.hotTopics', badge: summary.data?.draft_hot_topics },
    { to: '/admin/reports', labelKey: 'admin.nav.reports', badge: summary.data?.open_reports },
    { to: '/admin/users', labelKey: 'admin.nav.users' },
  ]

  const sidebar = (
    <nav aria-label={t('admin.nav.label')} className="flex h-full flex-col gap-1">
      {items.map((item) =>
        item.step ? (
          <span
            key={item.to}
            className="flex items-center justify-between rounded-lg px-3 py-2.5 text-sm text-white/40"
            title={t('placeholder.comingInStep', { step: item.step })}
          >
            {t(item.labelKey)}
            <span className="text-[10px]">{t('admin.stepBadge', { step: item.step })}</span>
          </span>
        ) : (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            className={({ isActive }) =>
              'flex items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ' +
              (isActive ? 'bg-white text-navy-900' : 'text-white/85 hover:bg-white/10')
            }
          >
            {t(item.labelKey)}
            {item.badge ? (
              <span className="rounded-full bg-coral-700 px-2 py-0.5 text-xs font-bold text-white">
                {item.badge}
              </span>
            ) : null}
          </NavLink>
        ),
      )}
      <div className="mt-auto rounded-lg bg-white/10 p-3 text-xs text-white/80">
        {user && (
          <p>
            {t('admin.signedInAs')} <strong className="text-white">{user.display_name}</strong>
          </p>
        )}
        <p className="mt-1">{t('admin.onlyAdmins')}</p>
        <Link to="/" className="mt-2 block font-semibold text-white hover:underline">
          ← {t('admin.backToSite')}
        </Link>
      </div>
    </nav>
  )

  const brand = (
    <Link to="/admin" className="flex items-center gap-2">
      <LogoMark />
      <span className="text-lg font-extrabold text-white">
        Nxt<span className="text-coral-500">Step</span>
      </span>
      <span className="chip bg-white/15 text-white">ADMIN</span>
    </Link>
  )

  return (
    <div className="min-h-dvh bg-page md:flex">
      <SkipLink />
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col gap-6 bg-navy-900 p-4 md:flex">
        {brand}
        {sidebar}
      </aside>

      {/* Phone top bar + slide-down menu */}
      <div className="bg-navy-900 p-3 md:hidden">
        <div className="flex items-center justify-between">
          {brand}
          <button
            type="button"
            className="rounded-lg p-2 text-white hover:bg-white/10"
            aria-expanded={menuOpen}
            aria-label={menuOpen ? t('menu.close') : t('menu.open')}
            onClick={() => setOpenedOn(menuOpen ? null : pathname)}
          >
            {menuOpen ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
        </div>
        {menuOpen && <div className="mt-3">{sidebar}</div>}
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex justify-end px-4 pt-4 sm:px-6 lg:px-8">
          <LanguageSwitch />
        </div>
        <main id="main" tabIndex={-1} className="outline-none">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
