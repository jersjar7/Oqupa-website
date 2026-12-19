// COV-07 — the red line the concept draws under a field or a form when
// something failed: the (!) in alert red and the words beside it (w-forgot-
// offline C83, w-newpass-offline C84, w-x-password-wrong C80, w-x-phonechange-
// save C38). The same look as CodeField's expired and locked lines.
import type { ReactNode } from 'react'
import { AlertCircle } from 'lucide-react'

export default function ErrorLine({ id, className = '', children }: { id?: string; className?: string; children: ReactNode }) {
  return (
    <p id={id} role="alert" className={`flex items-start gap-1.5 font-sans text-[15px] leading-5 text-error-strong ${className}`}>
      <AlertCircle aria-hidden="true" className="mt-0.5 h-[17px] w-[17px] shrink-0 text-error" />
      <span>{children}</span>
    </p>
  )
}
