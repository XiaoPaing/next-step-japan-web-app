/** Shapes of API responses. They match the backend schemas (see /api/docs). */

export interface Health {
  status: 'ok'
  version: string
  database: 'ok' | 'error' | 'not_configured'
  time: string
}

/** Every list endpoint returns this shape (HLD §9). */
export interface Page<T> {
  items: T[]
  total: number
  page: number
  per_page: number
}
