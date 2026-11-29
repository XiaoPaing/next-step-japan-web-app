import { describe, expect, it } from 'vitest'

import en from './en.json'
import ja from './ja.json'

/** All keys in a nested object, e.g. ["nav.schools", "nav.japanese", ...] */
function keys(obj: object, prefix = ''): string[] {
  return Object.entries(obj).flatMap(([key, value]) =>
    typeof value === 'object' && value !== null
      ? keys(value, `${prefix}${key}.`)
      : [`${prefix}${key}`],
  )
}

describe('translations', () => {
  it('Japanese has exactly the same keys as English', () => {
    // If this fails, a text was added to one language file but not the other.
    expect(keys(ja).sort()).toEqual(keys(en).sort())
  })

  it('no translation is empty', () => {
    const empty = (obj: object) =>
      keys(obj).filter((k) => k.split('.').reduce<unknown>((o, p) => (o as never)[p], obj) === '')
    expect(empty(en)).toEqual([])
    expect(empty(ja)).toEqual([])
  })
})
