import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

/** The NxtStep mark: an "N" with a coral arrow pointing up (from the UI design). */
export function LogoMark({ className = 'size-8' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <circle cx="16" cy="16" r="16" className="fill-brand-600" />
      <path
        d="M9.5 23V9.5L18 20V9.5"
        fill="none"
        stroke="#fff"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M22.5 22.5V9.5M19 13l3.5-3.5L26 13"
        fill="none"
        className="stroke-coral-500"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

interface LogoProps {
  /** "light" for white backgrounds, "dark" for navy backgrounds. */
  tone?: 'light' | 'dark'
}

export function Logo({ tone = 'light' }: LogoProps) {
  const { t } = useTranslation()
  return (
    <Link to="/" className="inline-flex items-center gap-2" aria-label={t('nav.home')}>
      <LogoMark />
      <span className="text-lg font-extrabold tracking-tight">
        <span className={tone === 'light' ? 'text-ink' : 'text-white'}>Nxt</span>
        <span className={tone === 'light' ? 'text-brand-600' : 'text-coral-500'}>Step</span>
      </span>
    </Link>
  )
}
