/** Shapes of API responses. They match the backend schemas (see /api/docs). */

export interface Health {
  status: 'ok'
  version: string
  database: 'ok' | 'error' | 'not_configured'
  time: string
}

export type Role = 'student' | 'admin'
export type Lang = 'en' | 'ja'
export type JlptLevel = 'N1' | 'N2' | 'N3' | 'N4' | 'N5'

export interface User {
  id: number
  email: string
  display_name: string
  role: Role
  preferred_lang: Lang
  jlpt_level: JlptLevel | null
  email_verified: boolean
  created_at: string
}

export interface AuthResponse {
  access_token: string
  user: User
}

export interface Message {
  message: string
}

/** Every list endpoint returns this shape (HLD §9). */
export interface Page<T> {
  items: T[]
  total: number
  page: number
  per_page: number
}
