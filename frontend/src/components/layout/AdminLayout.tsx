import { useTranslation } from 'react-i18next'
import { Link, Outlet } from 'react-router'

import { LogoMark } from './Logo'

/**
 * Frame for the admin area (design p.15–16): dark sidebar + content.
 * The menu items and the admin-only check are added in step 1.8.
 */
export function AdminLayout() {
  const { t } = useTranslation()

  return (
    <div className="flex min-h-dvh">
      <aside className="hidden w-60 shrink-0 flex-col bg-navy-900 p-4 text-white md:flex">
        <Link to="/admin" className="flex items-center gap-2">
          <LogoMark />
          <span className="text-lg font-extrabold">
            Nxt<span className="text-coral-500">Step</span>
          </span>
          <span className="chip bg-white/15 text-white">ADMIN</span>
        </Link>
        <div className="mt-auto rounded-lg bg-white/10 p-3 text-xs text-white/80">
          {t('admin.onlyAdmins')}
          <Link to="/" className="mt-2 block font-semibold text-white hover:underline">
            ← {t('admin.backToSite')}
          </Link>
        </div>
      </aside>
      <main className="flex-1 bg-page">
        <Outlet />
      </main>
    </div>
  )
}
