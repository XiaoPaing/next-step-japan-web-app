import { createContext } from 'react'

import type { User } from '@/lib/types'

import type { SignInData, SignUpData } from './session'

/**
 * loading    checking for a saved session when the site opens (very short)
 * guest      nobody is signed in
 * signedIn   `user` is the signed-in user
 */
export type AuthStatus = 'loading' | 'guest' | 'signedIn'

export interface AuthContextValue {
  status: AuthStatus
  user: User | null
  signIn: (data: SignInData) => Promise<User>
  signUp: (data: SignUpData) => Promise<User>
  signOut: () => Promise<void>
  /** Replace the user after a profile change (e.g. PATCH /me). */
  setUser: (user: User) => void
}

export const AuthContext = createContext<AuthContextValue | null>(null)
