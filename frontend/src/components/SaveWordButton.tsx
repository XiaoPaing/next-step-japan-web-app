import { Star } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router'

import { useAuth } from '@/auth/useAuth'
import { type SaveTarget, savedIdFor, useSavedWords, useToggleSavedWord } from '@/lib/japanese'

/**
 * The star on study cards and hot topic words (design p.12): save the word to
 * My page → Saved words. Guests are sent to sign in and come back afterwards.
 */
export function SaveWordButton({ target, word, size = 'md' }: { target: SaveTarget; word: string; size?: 'sm' | 'md' }) {
  const { t } = useTranslation()
  const { status } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const words = useSavedWords()
  const toggle = useToggleSavedWord()

  const savedId = savedIdFor(words.data, target)
  const on = savedId !== undefined

  function click() {
    if (status !== 'signedIn') {
      navigate(`/signin?next=${encodeURIComponent(location.pathname + location.search)}`)
      return
    }
    if (savedId !== undefined && savedId < 0) return // still being saved
    toggle.mutate({ target, savedId })
  }

  const box = size === 'sm' ? 'size-7' : 'size-9'
  return (
    <button
      type="button"
      onClick={click}
      aria-pressed={on}
      aria-label={t('jp.save', { word })}
      title={status === 'signedIn' ? (on ? t('jp.unsaveTitle') : t('jp.saveTitle')) : t('jp.signInToSave')}
      className={
        `grid ${box} shrink-0 place-items-center rounded-lg border transition-colors ` +
        (on ? 'border-coral-100 bg-coral-100 text-coral-800' : 'border-line bg-white text-muted hover:border-coral-500 hover:text-coral-800')
      }
    >
      <Star className={`size-4 ${on ? 'fill-current' : ''}`} aria-hidden="true" />
    </button>
  )
}
