import { Search } from 'lucide-react'
import { useEffect, useState } from 'react'

interface Props {
  value: string
  onSearch: (q: string) => void
  label: string
  placeholder: string
  className?: string
}

/**
 * Search box that searches after you stop typing for a moment (not on every key).
 * Used on the school and scholarship pages.
 */
export function SearchBox({ value, onSearch, label, placeholder, className = '' }: Props) {
  const [text, setText] = useState(value)
  const [lastValue, setLastValue] = useState(value)

  // The URL changed from outside (e.g. Reset): show the new value.
  if (value !== lastValue) {
    setLastValue(value)
    setText(value)
  }

  useEffect(() => {
    if (text.trim() === value.trim()) return
    const timer = setTimeout(() => onSearch(text), 350)
    return () => clearTimeout(timer)
  }, [text, value, onSearch])

  return (
    <form
      role="search"
      className={`relative w-full md:max-w-sm ${className}`}
      onSubmit={(e) => {
        e.preventDefault()
        onSearch(text)
      }}
    >
      <Search
        className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted"
        aria-hidden="true"
      />
      <input
        type="search"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={placeholder}
        aria-label={label}
        className="w-full rounded-xl border border-line bg-white py-3 pl-12 pr-4 text-base text-ink outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
      />
    </form>
  )
}
