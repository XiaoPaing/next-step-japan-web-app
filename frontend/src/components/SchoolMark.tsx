import { useState } from 'react'

import { TYPE_MARK } from '@/lib/schoolDisplay'

/**
 * A school's round icon: its logo filling the whole circle, or the type letter
 * (大 / 専 / 短) when there is no logo or the logo address no longer loads.
 * Decorative (the school's name is always next to it), so hidden from screen readers.
 */
export function SchoolMark({
  type,
  emblemUrl,
  className = '',
}: {
  type: string
  emblemUrl: string | null
  /** Size and text size, e.g. "size-14 text-xl" */
  className?: string
}) {
  const [broken, setBroken] = useState<string | null>(null)
  const showLogo = emblemUrl !== null && emblemUrl !== '' && broken !== emblemUrl

  return (
    <span
      className={`grid shrink-0 place-items-center overflow-hidden rounded-full border border-line font-bold text-brand-600 ${
        showLogo ? 'bg-white' : 'bg-brand-50'
      } ${className}`}
      aria-hidden="true"
    >
      {showLogo ? (
        <img
          src={emblemUrl}
          alt=""
          className="size-full object-cover"
          referrerPolicy="no-referrer"
          onError={() => setBroken(emblemUrl)}
        />
      ) : (
        (TYPE_MARK[type] ?? '学')
      )}
    </span>
  )
}
