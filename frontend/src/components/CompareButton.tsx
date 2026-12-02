import { Check, Plus } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router'

import { useAuth } from '@/auth/useAuth'
import { COMPARE_MAX, type CompareType, useCompareLists, useSaveCompare } from '@/lib/compare'

/**
 * "+ Compare" / "✓ Added" (design p.6–7). A 4th pick is blocked with a message
 * (HLD F2 step 4). Guests are sent to sign in and come back afterwards.
 */
export function CompareButton({
  type,
  id,
  name,
  text,
  className = '',
}: {
  type: CompareType
  id: number
  /** For screen readers: "Compare: Waseda University" */
  name: string
  /** Visible text when not added yet (default "Compare") */
  text?: string
  className?: string
}) {
  const { t } = useTranslation()
  const { status } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const lists = useCompareLists()
  const save = useSaveCompare()
  const [full, setFull] = useState(false)

  // The "up to 3" message goes away by itself after a few seconds.
  useEffect(() => {
    if (!full) return
    const timer = setTimeout(() => setFull(false), 5000)
    return () => clearTimeout(timer)
  }, [full])

  const ids = lists.data?.[type] ?? []
  const added = ids.includes(id)

  function click() {
    if (status !== 'signedIn') {
      navigate(`/signin?next=${encodeURIComponent(location.pathname + location.search)}`)
      return
    }
    if (added) {
      save.mutate({ type, ids: ids.filter((i) => i !== id) })
    } else if (ids.length >= COMPARE_MAX) {
      setFull(true)
    } else {
      setFull(false)
      save.mutate({ type, ids: [...ids, id] })
    }
  }

  return (
    <span className={`relative z-10 inline-flex flex-col items-end ${className}`}>
      <button
        type="button"
        onClick={click}
        aria-pressed={added}
        aria-label={t('compare.button', { name })}
        className={
          'inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-sm font-semibold transition-colors ' +
          (added
            ? 'border-brand-600 bg-brand-600 text-white'
            : 'border-line bg-white text-ink hover:border-brand-600 hover:text-brand-600')
        }
      >
        {added ? <Check className="size-4" aria-hidden="true" /> : <Plus className="size-4" aria-hidden="true" />}
        {added ? t('compare.added') : (text ?? t('compare.add'))}
      </button>
      {full && (
        <span role="alert" className="mt-1 max-w-56 text-right text-xs font-medium text-coral-600">
          {t('compare.full', { max: COMPARE_MAX })}
        </span>
      )}
    </span>
  )
}
