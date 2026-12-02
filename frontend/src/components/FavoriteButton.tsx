import { Heart } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router'

import { useAuth } from '@/auth/useAuth'
import { type FavoriteType, useFavoriteIds, useToggleFavorite } from '@/lib/favorites'

/**
 * The heart button on cards and detail pages (design p.6–7, p.13).
 * Guests are sent to sign in and come back to the same page afterwards.
 */
export function FavoriteButton({
  type,
  id,
  name,
  size = 'md',
  className = '',
}: {
  type: FavoriteType
  id: number
  /** What is favorited, for screen readers: "Favorite: Waseda University" */
  name: string
  size?: 'sm' | 'md'
  className?: string
}) {
  const { t } = useTranslation()
  const { status } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const ids = useFavoriteIds()
  const toggle = useToggleFavorite()

  const favoriteId = ids.data?.get(`${type}:${id}`)
  const on = favoriteId !== undefined

  function click() {
    if (status !== 'signedIn') {
      navigate(`/signin?next=${encodeURIComponent(location.pathname + location.search)}`)
      return
    }
    // A brand-new favorite has a temporary id (below 0) until the server answers.
    if (favoriteId !== undefined && favoriteId < 0) return
    toggle.mutate({ type, id, favoriteId })
  }

  const box = size === 'sm' ? 'size-8' : 'size-10'
  return (
    <button
      type="button"
      onClick={click}
      aria-pressed={on}
      aria-label={t('favorites.button', { name })}
      title={status === 'signedIn' ? (on ? t('favorites.remove') : t('favorites.add')) : t('favorites.signIn')}
      className={
        `relative z-10 grid ${box} shrink-0 place-items-center rounded-xl border transition-colors ` +
        (on
          ? 'border-coral-100 bg-coral-100 text-coral-600'
          : 'border-line bg-white text-muted hover:border-coral-500 hover:text-coral-600') +
        ` ${className}`
      }
    >
      <Heart className={`size-[18px] ${on ? 'fill-current' : ''}`} aria-hidden="true" />
    </button>
  )
}
