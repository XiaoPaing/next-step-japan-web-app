import { ShieldAlert } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, Navigate, Outlet, useLocation } from 'react-router'

import { useAuth } from './useAuth'

/**
 * Wrap routes that need sign-in. Guests are sent to /signin and come back after.
 * With `admin`, students see a "not allowed" message instead.
 * (The API checks again on every request; this only decides what to show.)
 */
export function RequireAuth({ admin = false, children }: { admin?: boolean; children?: ReactNode }) {
  const { status, user } = useAuth()
  const location = useLocation()
  const { t } = useTranslation()

  if (status === 'loading') {
    return <div className="min-h-[50vh]" aria-busy="true" />
  }
  if (status === 'guest') {
    const next = location.pathname + location.search
    return <Navigate to={`/signin?next=${encodeURIComponent(next)}`} replace />
  }
  if (admin && user?.role !== 'admin') {
    return (
      <div className="container-page py-20 text-center">
        <ShieldAlert className="mx-auto size-12 text-coral-500" aria-hidden="true" />
        <h1 className="mt-4 text-2xl">{t('forbidden.title')}</h1>
        <p className="mt-2 text-muted">{t('forbidden.text')}</p>
        <Link to="/" className="btn-primary mt-8">
          {t('notFound.backHome')}
        </Link>
      </div>
    )
  }
  return children ?? <Outlet />
}
