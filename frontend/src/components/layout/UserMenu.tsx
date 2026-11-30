import { ChevronDown, LayoutDashboard, LogOut, User as UserIcon } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router'

import { useAuth } from '@/auth/useAuth'

export function Avatar({ name }: { name: string }) {
  return (
    <span
      className="grid size-9 shrink-0 place-items-center rounded-full bg-coral-100 text-sm font-bold text-ink"
      aria-hidden="true"
    >
      {name.trim().charAt(0).toUpperCase() || '?'}
    </span>
  )
}

/** Avatar + "My page" button in the header (design p.7), with a small menu. */
export function UserMenu() {
  const { t } = useTranslation()
  const { user, signOut } = useAuth()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  // Close when clicking outside the menu or pressing Escape.
  useEffect(() => {
    if (!open) return
    const onClick = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onClick)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onClick)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  if (!user) return null

  async function handleSignOut() {
    setOpen(false)
    await signOut()
    navigate('/')
  }

  const item = 'flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm hover:bg-page'

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="menu"
        className="flex items-center gap-2 rounded-full py-1 pl-1 pr-2 hover:bg-page"
      >
        <Avatar name={user.display_name} />
        <span className="text-sm font-semibold">{t('nav.myPage')}</span>
        <ChevronDown className="size-4 text-muted" aria-hidden="true" />
      </button>

      {open && (
        <div role="menu" className="card absolute right-0 mt-2 w-60 p-2">
          <div className="border-b border-line px-3 pb-2 pt-1">
            <p className="truncate font-semibold">{user.display_name}</p>
            <p className="truncate text-xs text-muted">{user.email}</p>
          </div>
          <div className="pt-2">
            <Link role="menuitem" to="/me" className={item} onClick={() => setOpen(false)}>
              <UserIcon className="size-4 text-muted" aria-hidden="true" />
              {t('nav.myPage')}
            </Link>
            {user.role === 'admin' && (
              <Link role="menuitem" to="/admin" className={item} onClick={() => setOpen(false)}>
                <LayoutDashboard className="size-4 text-muted" aria-hidden="true" />
                {t('nav.admin')}
              </Link>
            )}
            <button role="menuitem" type="button" className={item} onClick={handleSignOut}>
              <LogOut className="size-4 text-muted" aria-hidden="true" />
              {t('auth.signOut')}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
