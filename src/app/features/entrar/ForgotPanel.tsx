import { useState } from 'react'
import { Mail } from 'lucide-react'
import { authService } from '@/services/authService'
import { Input } from '@/app/components/ui'
import Button from '@/app/components/ui/Button'
import { accountToast } from '@/app/features/ajustes/accountToast'
import { EMAIL_SIGNIN_COPY as C, codeOf, forgotOutcome, looksLikeEmail } from './emailSignIn'
import ErrorLine from '@/app/components/ui/ErrorLine'

/**
 * ONB-02 — Olvidé mi contraseña (w-forgot) and its reply (w-forgot-sent).
 *
 * ADR-026: the reply is the same whether or not the address has an account —
 * «Si hay una cuenta con …, te llegó un enlace». The server (PUB-11) and
 * Firebase already send nothing for an unknown address and answer the same;
 * forgotOutcome() turns any "no such account" a lighter project might still
 * give into that same reply. Only answers that say nothing about the address
 * (too many tries, no connection) stay on the step.
 */
export default function ForgotPanel({
  initialEmail = '',
  onBackToSignIn,
  headingLevel = 'h2',
}: {
  initialEmail?: string
  /** «Volver a entrar», with the address she typed. */
  onBackToSignIn: (email: string) => void
  headingLevel?: 'h1' | 'h2'
}) {
  const [email, setEmail] = useState(initialEmail)
  const [sentTo, setSentTo] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  // COV-07 (w-forgot-offline, C83): no connection is not the address's fault —
  // its line goes under the field without marking it.
  const [offline, setOffline] = useState(false)
  const [busy, setBusy] = useState(false)
  const Heading = headingLevel

  async function send(address: string): Promise<boolean> {
    setBusy(true)
    try {
      await authService.requestPasswordReset(address)
      return true
    } catch (err) {
      const outcome = forgotOutcome(codeOf(err))
      if (outcome === 'sent') return true
      setOffline(outcome === 'network')
      setError(
        outcome === 'too-many' ? C.tooMany
          : outcome === 'network' ? C.network
          : outcome === 'invalid-email' ? C.invalidEmail
          : C.sendFailed,
      )
      return false
    } finally {
      setBusy(false)
    }
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (busy) return
    const address = email.trim()
    if (!looksLikeEmail(address)) {
      setOffline(false)
      setError(C.invalidEmail)
      return
    }
    setError(null)
    setOffline(false)
    if (await send(address)) setSentTo(address)
  }

  async function onResend() {
    if (busy || !sentTo) return
    setError(null)
    if (await send(sentTo)) accountToast(C.resent)
  }

  if (sentTo) {
    return (
      <div>
        <div className="flex flex-col items-center gap-2.5 pt-1 text-center">
          <div className="flex h-[76px] w-[76px] items-center justify-center rounded-full bg-green-soft">
            <Mail className="h-[38px] w-[38px] text-secondary" strokeWidth={1.8} aria-hidden="true" />
          </div>
          <Heading className="font-serif text-[22px] font-normal leading-snug text-ink">{C.sentTitle}</Heading>
          <p className="font-sans text-base text-ink-secondary">{C.sent(sentTo)}</p>
          <p className="font-sans text-sm text-ink-secondary">{C.sentSocial}</p>
        </div>
        {error && <ErrorLine className="mt-3 justify-center text-center">{error}</ErrorLine>}
        {/* As drawn: VOLVER A ENTRAR left, REENVIAR CORREO right, equal widths; stacked on a phone, the action on top. */}
        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row">
          <Button type="button" variant="ghost" className="w-full sm:flex-1" onClick={() => onBackToSignIn(sentTo)}>{C.backToSignIn}</Button>
          <Button type="button" variant="outline" className="w-full sm:flex-1" onClick={onResend} disabled={busy}>{C.resend}</Button>
        </div>
      </div>
    )
  }

  return (
    <form onSubmit={onSubmit} noValidate>
      <Heading className="font-serif text-[28px] font-normal leading-tight text-ink">{C.forgotTitle}</Heading>
      <p className="mt-1.5 font-sans text-base text-ink-secondary">{C.forgotLine}</p>
      <div className="mt-5">
        <Input
          label={C.email}
          type="email"
          autoComplete="email"
          autoFocus
          value={email}
          error={offline ? undefined : error ?? undefined}
          errorIcon
          onChange={(e: React.ChangeEvent<HTMLInputElement>) => setEmail(e.target.value)}
        />
        {offline && error && <ErrorLine className="mt-1.5">{error}</ErrorLine>}
      </div>
      <Button type="submit" variant="main" isLoading={busy} className="mt-6 w-full">{C.send}</Button>
    </form>
  )
}
