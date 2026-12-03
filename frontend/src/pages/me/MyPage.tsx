import { Bell, BookmarkCheck, Heart, Settings, Star } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, NavLink, Outlet, useSearchParams } from 'react-router'

import { Alert } from '@/components/form/Alert'
import { FavoriteButton } from '@/components/FavoriteButton'
import { useAuth } from '@/auth/useAuth'
import type { Language } from '@/i18n'
import { useMeta } from '@/lib/catalog'
import { errorMessage } from '@/lib/errors'
import { type Favorite, FAVORITE_TYPES, type FavoriteType, useFavorites } from '@/lib/favorites'
import { formatDate, formatEventTime, pickText } from '@/lib/format'
import { prefectureName, scholarshipAmount, TYPE_MARK } from '@/lib/schoolDisplay'

function useLang(): Language {
  const { i18n } = useTranslation()
  return i18n.resolvedLanguage === 'ja' ? 'ja' : 'en'
}

/**
 * My page (design p.13): the sidebar stays, the right side is one of
 *   /me             favorites (step 2.1)
 *   /me/reminders   reminder emails (step 2.4)
 *   /me/account     profile and delete account (step 2.4)
 */
export function MyPage() {
  const { t } = useTranslation()
  const favorites = useFavorites()

  return (
    <div className="container-page grid gap-6 py-8 lg:grid-cols-[280px_1fr] lg:py-10">
      <h1 className="sr-only">{t('nav.myPage')}</h1>
      <Sidebar favoritesCount={favorites.data?.length} />
      <div className="min-w-0">
        <Outlet />
      </div>
    </div>
  )
}

export function MyFavorites() {
  const { t } = useTranslation()
  const favorites = useFavorites()
  return (
    <section aria-labelledby="favorites">
      <h2 id="favorites" className="text-3xl">
        {t('favorites.title')}
      </h2>
      {favorites.isError ? (
        <div className="mt-6">
          <Alert tone="error">{errorMessage(favorites.error, t)}</Alert>
        </div>
      ) : (
        <FavoritesList favorites={favorites.data} />
      )}
    </section>
  )
}

function Sidebar({ favoritesCount }: { favoritesCount?: number }) {
  const { t } = useTranslation()
  const { user } = useAuth()
  if (!user) return null
  const details = [t(`role.${user.role}`), user.jlpt_level && `JLPT ${user.jlpt_level}`].filter(Boolean).join(' · ')

  return (
    <aside className="card h-fit p-5">
      <div className="flex items-center gap-3">
        <span
          className="grid size-12 shrink-0 place-items-center rounded-full bg-brand-600 text-lg font-bold text-white"
          aria-hidden="true"
        >
          {user.display_name.slice(0, 1).toUpperCase()}
        </span>
        <div className="min-w-0">
          <p className="truncate font-bold">{user.display_name}</p>
          <p className="truncate text-sm text-muted">{user.email}</p>
        </div>
      </div>
      <p className="mt-3 text-sm text-muted">{details}</p>

      <nav aria-label={t('nav.myPage')} className="mt-5 border-t border-line pt-4">
        <ul className="space-y-1 text-sm font-medium">
          <MenuLink to="/me" icon={<Heart className="size-4" />} label={t('favorites.title')} count={favoritesCount} />
          <SoonItem icon={<BookmarkCheck className="size-4" />} label={t('myPage.savedWords')} step="3.2" />
          <MenuLink to="/me/reminders" icon={<Bell className="size-4" />} label={t('myPage.reminders')} />
          <MenuLink to="/me/account" icon={<Settings className="size-4" />} label={t('myPage.account')} />
        </ul>
      </nav>
    </aside>
  )
}

function MenuLink({ to, icon, label, count }: { to: string; icon: ReactNode; label: string; count?: number }) {
  return (
    <li>
      {/* NavLink adds aria-current="page" by itself when its address is open. `end`: /me only for /me. */}
      <NavLink
        to={to}
        end
        className={({ isActive }) =>
          'flex items-center gap-3 rounded-xl px-3 py-2.5 ' + (isActive ? 'bg-brand-50 text-brand-700' : 'hover:bg-page')
        }
      >
        <span aria-hidden="true">{icon}</span> {label}
        {count !== undefined && <span className="ml-auto text-xs">{count}</span>}
      </NavLink>
    </li>
  )
}

/** A menu entry for a section that a later step builds (greyed out). */
function SoonItem({ icon, label, step }: { icon: ReactNode; label: string; step: string }) {
  const { t } = useTranslation()
  return (
    <li>
      <span className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-muted opacity-70" title={t('placeholder.comingInStep', { step })}>
        <span aria-hidden="true">{icon}</span> {label}
        <span className="ml-auto text-xs">{t('myPage.soon')}</span>
      </span>
    </li>
  )
}

// ---------- Favorites ----------

const TABS = ['all', ...FAVORITE_TYPES] as const
type Tab = (typeof TABS)[number]

function FavoritesList({ favorites }: { favorites?: Favorite[] }) {
  const { t } = useTranslation()
  const [params, setParams] = useSearchParams()
  const tab: Tab = (TABS as readonly string[]).includes(params.get('tab') ?? '') ? (params.get('tab') as Tab) : 'all'
  const shown = favorites?.filter((f) => tab === 'all' || f.target_type === tab)

  return (
    <>
      <div className="mt-4 flex gap-1 overflow-x-auto border-b border-line" role="tablist" aria-label={t('favorites.title')}>
        {TABS.map((key) => {
          const count = favorites?.filter((f) => key === 'all' || f.target_type === key).length
          return (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={tab === key}
              onClick={() => setParams(key === 'all' ? {} : { tab: key }, { replace: true })}
              className={
                '-mb-px shrink-0 border-b-2 px-4 py-2.5 text-sm font-semibold ' +
                (tab === key ? 'border-brand-600 text-brand-700' : 'border-transparent text-muted hover:text-ink')
              }
            >
              {t(`favorites.tab.${key}`)}
              {count !== undefined && count > 0 && <span className="ml-1.5 text-xs font-normal">{count}</span>}
            </button>
          )
        })}
      </div>

      <div role="tabpanel" className="mt-4">
        {shown === undefined ? (
          <p className="py-10 text-center text-muted">{t('common.loading')}</p>
        ) : shown.length === 0 ? (
          <EmptyFavorites tab={tab} />
        ) : (
          <ul className="space-y-3">
            {shown.map((f) => (
              <FavoriteRow key={f.id} favorite={f} />
            ))}
          </ul>
        )}
      </div>
    </>
  )
}

function EmptyFavorites({ tab }: { tab: Tab }) {
  const { t } = useTranslation()
  return (
    <div className="card p-10 text-center">
      <Star className="mx-auto size-10 text-coral-500" aria-hidden="true" />
      <p className="mt-3 font-bold">{t(tab === 'all' ? 'favorites.empty' : 'favorites.emptyTab')}</p>
      <p className="mt-1 text-sm text-muted">{t('favorites.emptyHint')}</p>
      <div className="mt-5 flex flex-wrap justify-center gap-3">
        <Link to="/schools" className="btn-primary">
          {t('nav.schools')}
        </Link>
        <Link to="/scholarships" className="btn-outline">
          {t('nav.scholarships')}
        </Link>
      </div>
    </div>
  )
}

const MARK: Record<Exclude<FavoriteType, 'school'>, string> = { major: '学', scholarship: '¥', event: '日' }

function FavoriteRow({ favorite }: { favorite: Favorite }) {
  const { t } = useTranslation()
  const lang = useLang()
  const meta = useMeta()
  const { item, target_type: type } = favorite

  if (!item) {
    return (
      <li className="card flex items-center gap-4 p-4 opacity-75">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-page text-lg font-bold text-muted" aria-hidden="true">
          ?
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-bold">{t('favorites.unavailable')}</p>
          <p className="text-sm text-muted">{t(`favorites.type.${type}`)}</p>
        </div>
        <FavoriteButton type={type} id={favorite.target_id} name={t('favorites.unavailable')} size="sm" />
      </li>
    )
  }

  const name = pickText(item.name_ja, item.name_en, lang).text
  const schoolName = item.school ? pickText(item.school.name_ja, item.school.name_en, lang).text : ''
  let link = '/'
  let subtitle = ''
  let when: { label: string; tone: 'brand' | 'coral' } | null = null

  if (type === 'school' && item.school) {
    link = `/schools/${item.school.slug}`
    const city = pickText(item.city_ja ?? null, item.city_en ?? null, lang).text
    subtitle = [t(`schoolType.${item.school.type}`), [city, prefectureName(item.school.prefecture, meta.data, lang)].filter(Boolean).join(', ')].join(' · ')
    if (item.next_open_campus) when = { label: t('favorites.openCampus', { date: formatDate(item.next_open_campus, lang) }), tone: 'brand' }
    else if (item.next_deadline) when = { label: t('favorites.deadline', { date: formatDate(item.next_deadline, lang) }), tone: 'coral' }
  } else if (type === 'major' && item.school) {
    link = `/schools/${item.school.slug}?major=${favorite.target_id}`
    subtitle = `${schoolName} · ${t('favorites.type.major')}`
    if (item.next_deadline) when = { label: t('favorites.deadline', { date: formatDate(item.next_deadline, lang) }), tone: 'coral' }
  } else if (type === 'scholarship') {
    link = `/scholarships/${item.slug}`
    const amount = item.amount_type
      ? scholarshipAmount({ amount_type: item.amount_type, amount: item.amount ?? null, reduction_rate: item.reduction_rate ?? null }, t, lang)
      : ''
    subtitle = [t(`providerType.${item.provider_type}`), pickText(item.provider_ja ?? '', item.provider_en ?? null, lang).text, amount]
      .filter(Boolean)
      .join(' · ')
    if (item.next_deadline) when = { label: t('favorites.deadline', { date: formatDate(item.next_deadline, lang) }), tone: 'coral' }
  } else if (type === 'event' && item.school && item.start_at) {
    link = `/schools/${item.school.slug}`
    subtitle = `${schoolName} · ${formatEventTime(item.start_at, item.end_at ?? null, lang)}`
    when = { label: formatDate(item.start_at, lang), tone: 'brand' }
  }

  const mark = type === 'school' && item.school ? TYPE_MARK[item.school.type] : MARK[type as keyof typeof MARK]
  return (
    <li className="card group relative flex items-center gap-4 p-4 transition-shadow hover:shadow-md">
      <span
        className={`grid size-11 shrink-0 place-items-center rounded-xl text-lg font-bold ${type === 'scholarship' ? 'bg-coral-100 text-coral-600' : 'bg-brand-50 text-brand-600'}`}
        aria-hidden="true"
      >
        {mark}
      </span>
      <div className="min-w-0 flex-1">
        <Link to={link} className="font-bold after:absolute after:inset-0 after:rounded-card hover:text-brand-600">
          {name}
        </Link>
        <p className="truncate text-sm text-muted">{subtitle}</p>
      </div>
      {when && (
        <span className={`chip hidden shrink-0 sm:inline-flex ${when.tone === 'brand' ? 'bg-brand-50 text-brand-700' : 'bg-coral-100 text-ink'}`}>
          {when.label}
        </span>
      )}
      <FavoriteButton type={type} id={favorite.target_id} name={name} size="sm" />
    </li>
  )
}
