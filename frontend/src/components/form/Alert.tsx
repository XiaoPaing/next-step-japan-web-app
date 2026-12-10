import { CircleAlert, CircleCheck } from 'lucide-react'
import type { ReactNode } from 'react'

/** A coloured message box: red for errors, green for success. Screen readers announce it. */
export function Alert({ tone, children }: { tone: 'error' | 'success'; children: ReactNode }) {
  const styles =
    tone === 'error'
      ? 'border-coral-500/40 bg-coral-50 text-ink'
      : 'border-emerald-500/40 bg-emerald-50 text-ink'
  const Icon = tone === 'error' ? CircleAlert : CircleCheck
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={`flex items-start gap-3 rounded-xl border p-4 text-sm ${styles}`}
    >
      <Icon
        className={`mt-0.5 size-5 shrink-0 ${tone === 'error' ? 'text-coral-800' : 'text-emerald-600'}`}
        aria-hidden="true"
      />
      <div>{children}</div>
    </div>
  )
}
