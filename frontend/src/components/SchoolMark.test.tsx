import { fireEvent, render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { SchoolMark } from './SchoolMark'

describe('SchoolMark', () => {
  it('fills the circle with the logo', () => {
    const { container } = render(<SchoolMark type="university" emblemUrl="https://example.ac.jp/logo.png" />)

    const img = container.querySelector('img')!
    expect(img).toHaveAttribute('src', 'https://example.ac.jp/logo.png')
    expect(img).toHaveClass('size-full', 'object-cover')
    expect(container.firstChild).toHaveClass('rounded-full')
    expect(container).not.toHaveTextContent('大')
  })

  it('shows the type letter without a logo', () => {
    const { container } = render(<SchoolMark type="vocational" emblemUrl={null} />)

    expect(container.querySelector('img')).toBeNull()
    expect(container).toHaveTextContent('専')
  })

  it('falls back to the letter when the logo no longer loads', () => {
    const { container } = render(<SchoolMark type="university" emblemUrl="https://example.ac.jp/gone.png" />)

    fireEvent.error(container.querySelector('img')!)

    expect(container.querySelector('img')).toBeNull()
    expect(container).toHaveTextContent('大')
  })
})
