import { Menu, X } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, NavLink, useLocation, useNavigate } from 'react-router'

import { useAuth } from '@/auth/useAuth'

import { LanguageSwitch } from './LanguageSwitch'
import { Logo } from './Logo'
import { MAIN_NAV } from './nav'
import { Avatar, UserMenu } from './UserMenu'

/**
 * Top bar on every public page (design p.1 / p.3).
 * Desktop: logo · menu · language · sign in / sign up (or the avatar menu when signed in).
 * Phone (under 768 px): logo · language · menu button that opens a panel.
 */
export function Header() {
  const { t } = useTranslation()
  const { pathname } = useLocation()
  // Remember on which page the phone menu was opened. On any other page it is
  // closed, so it closes by itself after you tap a link.
  const [openedOn, setOpenedOn] = useState<string | null>(null)
  const menuOpen = openedOn === pathname
  const { status, user, signOut } = useAuth()
  const navigate = useNavigate()

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-white/95 backdrop-blur">
      <div className="container-page flex h-16 items-center gap-6">
        <Logo />

        <nav aria-label={t('nav.main')} className="hidden md:block">
          <ul className="flex items-center gap-6 text-sm font-medium">
            {MAIN_NAV.map((item) => (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  className={({ isActive }) =>
                    'relative py-5 transition-colors ' +
                    (isActive
                      ? 'text-brand-600 after:absolute after:inset-x-0 after:bottom-3 after:h-0.5 after:rounded-full after:bg-brand-600'
                      : 'text-muted hover:text-ink')
                  }
                >
                  {t(item.labelKey)}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>

        <div className="ml-auto flex items-center gap-3">
          <LanguageSwitch />
          <div className="hidden min-w-40 items-center justify-end gap-3 md:flex">
            {status === 'signedIn' ? (
              <UserMenu />
            ) : status === 'guest' ? (
              <>
                <Link to="/signin" className="text-sm font-semibold text-ink hover:text-brand-600">
                  {t('auth.signIn')}
                </Link>
                <Link to="/signup" className="btn-primary">
                  {t('auth.signUpFree')}
                </Link>
              </>
            ) : null /* still checking the session: show nothing, so nothing flickers */}
          </div>
          <button
            type="button"
            className="rounded-lg p-2 text-ink hover:bg-page md:hidden"
            aria-expanded={menuOpen}
            aria-controls="mobile-menu"
            aria-label={menuOpen ? t('menu.close') : t('menu.open')}
            onClick={() => setOpenedOn(menuOpen ? null : pathname)}
          >
            {menuOpen ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
        </div>
      </div>

      {menuOpen && (
        <div id="mobile-menu" className="border-t border-line bg-white md:hidden">
          <nav aria-label={t('nav.main')} className="container-page py-3">
            <ul className="flex flex-col">
              {MAIN_NAV.map((item) => (
                <li key={item.to}>
                  <NavLink
                    to={item.to}
                    className={({ isActive }) =>
                      'block rounded-lg px-3 py-3 font-medium ' +
                      (isActive ? 'bg-brand-50 text-brand-600' : 'text-ink hover:bg-page')
                    }
                  >
                    {t(item.labelKey)}
                  </NavLink>
                </li>
              ))}
            </ul>
            {status === 'signedIn' && user ? (
              <div className="mt-3 border-t border-line pt-3">
                <div className="flex items-center gap-3 px-3 py-2">
                  <Avatar name={user.display_name} />
                  <span className="truncate font-semibold">{user.display_name}</span>
                </div>
                <Link to="/me" className="block rounded-lg px-3 py-3 font-medium hover:bg-page">
                  {t('nav.myPage')}
                </Link>
                {user.role === 'admin' && (
                  <Link to="/admin" className="block rounded-lg px-3 py-3 font-medium hover:bg-page">
                    {t('nav.admin')}
                  </Link>
                )}
                <button
                  type="button"
                  className="block w-full rounded-lg px-3 py-3 text-left font-medium hover:bg-page"
                  onClick={async () => {
                    await signOut()
                    navigate('/')
                  }}
                >
                  {t('auth.signOut')}
                </button>
              </div>
            ) : status === 'guest' ? (
              <div className="mt-3 grid grid-cols-2 gap-3 border-t border-line pt-3">
                <Link to="/signin" className="btn-outline">
                  {t('auth.signIn')}
                </Link>
                <Link to="/signup" className="btn-primary">
                  {t('auth.signUpFree')}
                </Link>
              </div>
            ) : null}
          </nav>
        </div>
      )}
    </header>
  )
}
