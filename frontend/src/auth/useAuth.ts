import { useContext } from 'react'

import { AuthContext } from './context'

/** Who is signed in? Use in any component:  const { status, user, signOut } = useAuth() */
export function useAuth() {
  const value = useContext(AuthContext)
  if (!value) throw new Error('useAuth must be used inside <AuthProvider>')
  return value
}
