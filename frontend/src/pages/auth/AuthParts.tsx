import { useTranslation } from 'react-i18next'
import { Link, NavLink, useSearchParams } from 'react-router'

/** "Sign in | Sign up" tabs at the top of the form (design p.14). Keeps ?next=. */
export function AuthTabs() {
  const { t } = useTranslation()
  const [params] = useSearchParams()
  const query = params.get('next') ? `?next=${encodeURIComponent(params.get('next')!)}` : ''
  const tab = ({ isActive }: { isActive: boolean }) =>
    'flex-1 rounded-lg py-2.5 text-center text-sm font-semibold transition-colors ' +
    (isActive ? 'bg-white text-ink shadow-sm' : 'text-muted hover:text-ink')

  return (
    <nav aria-label={t('auth.tabs')} className="mb-8 flex rounded-xl bg-brand-50 p-1">
      <NavLink to={`/signin${query}`} className={tab}>
        {t('auth.signIn')}
      </NavLink>
      <NavLink to={`/signup${query}`} className={tab}>
        {t('auth.signUp')}
      </NavLink>
    </nav>
  )
}

export function GuestLink() {
  const { t } = useTranslation()
  return (
    <Link to="/" className="mt-6 block text-center text-sm font-medium text-muted hover:text-ink">
      {t('authPanel.continueAsGuest')} →
    </Link>
  )
}
