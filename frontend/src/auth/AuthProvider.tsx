import { useQueryClient } from '@tanstack/react-query'
import { type ReactNode, useCallback, useEffect, useMemo, useState } from 'react'

import i18n from '@/i18n'
import { setTokenRenewer } from '@/lib/api'
import type { User } from '@/lib/types'

import { type AuthContextValue, type AuthStatus, AuthContext } from './context'
import * as session from './session'

/** Use the signed-in user's saved language for the whole site. */
function applyUserLanguage(user: User) {
  if (i18n.resolvedLanguage !== user.preferred_lang) void i18n.changeLanguage(user.preferred_lang)
}

/**
 * Keeps track of who is signed in, for the whole site.
 * On start it checks the refresh cookie, so a page reload keeps you signed in.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [status, setStatus] = useState<AuthStatus>('loading')
  const [user, setUserState] = useState<User | null>(null)

  const becomeUser = useCallback((next: User) => {
    setUserState(next)
    setStatus('signedIn')
  }, [])

  const becomeGuest = useCallback(() => {
    setUserState(null)
    setStatus('guest')
  }, [])

  useEffect(() => {
    // When the access token expires, the API client asks here for a new one.
    // If the session is gone (e.g. signed out in another tab), become a guest.
    setTokenRenewer(async () => {
      const result = await session.refreshSession()
      if (!result) becomeGuest()
      return result?.access_token ?? null
    })

    let cancelled = false
    session.refreshSession().then(
      (result) => {
        if (cancelled) return
        if (result) {
          becomeUser(result.user)
          applyUserLanguage(result.user)
        } else {
          becomeGuest()
        }
      },
      () => !cancelled && becomeGuest(),
    )
    return () => {
      cancelled = true
      setTokenRenewer(null)
    }
  }, [becomeGuest, becomeUser])

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user,
      signIn: async (data) => {
        const signedIn = await session.signIn(data)
        becomeUser(signedIn)
        applyUserLanguage(signedIn)
        return signedIn
      },
      signUp: async (data) => {
        const created = await session.signUp(data)
        becomeUser(created)
        applyUserLanguage(created)
        return created
      },
      signOut: async () => {
        try {
          await session.signOut()
        } finally {
          becomeGuest()
          queryClient.clear() // forget data that belonged to this user
        }
      },
      setUser: becomeUser,
    }),
    [status, user, becomeUser, becomeGuest, queryClient],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
