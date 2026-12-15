// DISC-21 — the seam where the website's «Entrar» window plugs into the
// contact gate.
//
// DISC-11 builds the ONE sign-in window over the current page (Google, Apple,
// then email). Until it is merged, the contact gate shows the gate's words
// over the listing with one ENTRAR, which opens the existing sign-in page and
// keeps the listing as the errand (the account pipeline brings the person
// back to it, and the contact window opens by itself).
//
// To plug DISC-11 in: call `registerContactSignInWindow(TheWindow)` once at
// start-up. TheWindow receives the same props. When it signs the person in
// over the page, PropertyPage notices the new session and carries on with the
// phone step or the contact window; it does not need `returnTo` for that, but
// must keep it as the errand if it leaves the page (email link, redirect).
import type { ComponentType } from 'react'
import { useNavigate } from 'react-router-dom'
import Modal from '@/app/components/ui/Modal'
import { Button } from '@/app/components/ui'
import { setReturnUrl } from '@/lib/utils'

export interface ContactSignInProps {
  open: boolean
  /** «Entra para contactar» */
  title: string
  /** «Confirma tu celular para escribirle a Lucía.» */
  body: string
  /** Where to come back to, with the intent: "/property/{id}#contactar". */
  returnTo: string
  onClose: () => void
  /** Told just before the person leaves the page to sign in. */
  onLeaveToSignIn?: () => void
}

let registered: ComponentType<ContactSignInProps> | null = null

/** DISC-11: put the website's «Entrar» window in place of the default. `null` restores it. */
export function registerContactSignInWindow(window: ComponentType<ContactSignInProps> | null): void {
  registered = window
}

function DefaultContactSignIn({ open, title, body, returnTo, onClose, onLeaveToSignIn }: ContactSignInProps) {
  const navigate = useNavigate()
  return (
    <Modal isOpen={open} onClose={onClose} title={title} placement="sheet" dataAttributes={{ 'data-window': 'contact-sign-in' }}>
      <p className="font-sans text-base leading-6 text-ink-secondary">{body}</p>
      <p className="mt-2 font-sans text-[15px] leading-[22px] text-ink-secondary">Tu número nunca aparece en público.</p>
      <Button
        type="button"
        variant="main"
        className="mt-6 w-full"
        onClick={() => {
          onLeaveToSignIn?.()
          setReturnUrl(returnTo)
          navigate('/app/login')
        }}
      >
        Entrar
      </Button>
      <Button type="button" variant="ghost" className="mt-2 w-full" onClick={onClose}>
        Ahora no
      </Button>
    </Modal>
  )
}

/** The contact gate's sign-in: DISC-11's window once registered, else the default. */
export function ContactSignIn(props: ContactSignInProps) {
  const Window = registered ?? DefaultContactSignIn
  return <Window {...props} />
}
