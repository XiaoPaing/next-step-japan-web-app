import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { renderApp } from '@/test/render'

describe('About page (step 3.1)', () => {
  it('credits every open data source with a link and its license', async () => {
    await renderApp('/about')

    expect(screen.getByRole('heading', { level: 1, name: 'About NxtStep' })).toBeInTheDocument()
    for (const [name, url, license] of [
      ['JLPT Resources', 'https://www.tanos.co.uk/jlpt/', 'CC BY'],
      ['KANJIDIC', 'https://www.edrdg.org/wiki/index.php/KANJIDIC_Project', 'CC BY-SA 4.0'],
      ['open-anki-jlpt-decks', 'https://github.com/jamsinclair/open-anki-jlpt-decks', 'MIT'],
      ['kanji-data', 'https://github.com/davidluzgouveia/kanji-data', 'MIT'],
    ]) {
      const link = screen.getByRole('link', { name })
      expect(link).toHaveAttribute('href', url)
      expect(link).toHaveAttribute('target', '_blank')
      const card = link.closest('li') as HTMLElement
      expect(within(card).getByRole('link', { name: license })).toBeInTheDocument()
    }
    expect(screen.getByText(/written by our team/)).toBeInTheDocument()
  })

  it('is linked from the footer', async () => {
    await renderApp('/')
    const footer = screen.getByRole('navigation', { name: 'Footer' })

    expect(within(footer).getByRole('link', { name: 'About & credits' })).toHaveAttribute('href', '/about')
  })
})
