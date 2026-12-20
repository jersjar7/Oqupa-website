// DISC-21 — the seam where the website's «Entrar» window plugs into the
// contact gate.
//
// DISC-11 builds the ONE sign-in window over the current page (Google, Apple,
// then email). Until it is merged, the contact gate shows the gate's words
// over the listing with one ENTRAR, which opens the existing sign-in page and
// keeps the listing as the errand (the account pipeline brings the person
// back to it, and the contact window opens by itself).
//
// DISC-11 is merged: with its switch (`webAccount`) on, the gate IS the one
// Entrar window (Google, Apple, email) with the gate's words. A sign-in over
// the page makes PropertyPage carry on with «Tu celular» or the contact
// window; the email link leaves with the listing as the errand. With
// `webAccount` off, the default below (the sign-in page) stays.
// `registerContactSignInWindow` remains for tests and future windows.
import { useEffect, useRef, type ComponentType } from 'react'
import { useNavigate } from 'react-router-dom'
import Modal from '@/app/components/ui/Modal'
import { Button } from '@/app/components/ui'
import { setReturnUrl } from '@/lib/utils'
import { useEntrarStore } from '@/app/features/entrar/entrarStore'
import { useWebAccount } from '@/app/features/entrar/webAccount'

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
  /** The Entrar window signed someone in and keeps them on the listing. */
  onSignedIn?: () => void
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
      <p className="text-pretty font-sans text-base leading-6 text-ink-secondary">{body}</p>
      {!body.includes('nunca aparece en público') && (
        <p className="mt-2 font-sans text-[15px] leading-[22px] text-ink-secondary">Tu número nunca aparece en público.</p>
      )}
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

/**
 * DISC-11's Entrar window, opened with the gate's words. Its close is passed
 * back: dismissed → onClose; left for the email page → onLeaveToSignIn;
 * signed in → nothing, PropertyPage carries on with the new session.
 */
function EntrarContactSignIn({ open, title, body, returnTo, onClose, onLeaveToSignIn, onSignedIn }: ContactSignInProps) {
  const isOpen = useEntrarStore((s) => s.isOpen)
  // Opens once per opening of the gate (open going true), never again on a re-render.
  const wasOpen = useRef(false)
  const opened = useRef(false)
  const callbacks = useRef({ onClose, onLeaveToSignIn, onSignedIn })
  callbacks.current = { onClose, onLeaveToSignIn, onSignedIn }
  useEffect(() => {
    if (open && !wasOpen.current) {
      opened.current = true
      useEntrarStore.getState().openEntrar({ title, body, returnTo })
    } else if (!open && opened.current) {
      // The gate was withdrawn (another listing, another person): its Entrar goes too (r2 #1).
      opened.current = false
      useEntrarStore.getState().closeEntrar()
    }
    wasOpen.current = open
  }, [open, title, body, returnTo])
  useEffect(() => {
    const store = useEntrarStore.getState()
    if (!opened.current || store.isOpen) return
    opened.current = false
    if (store.lastClose === 'left') callbacks.current.onLeaveToSignIn?.()
    // Signed in (staying, or off to the steps): not a dismissal, not "create account".
    else if (store.lastClose === 'signed-in' || store.lastClose === 'steps') callbacks.current.onSignedIn?.()
    else callbacks.current.onClose()
  }, [isOpen])
  // Leaving the listing with the window still up closes it.
  useEffect(() => () => {
    if (opened.current) useEntrarStore.getState().closeEntrar()
  }, [])
  return null
}

/** The contact gate's sign-in: a registered window, else DISC-11's Entrar (webAccount on), else the default. */
export function ContactSignIn(props: ContactSignInProps) {
  const webAccount = useWebAccount()
  const Window = registered ?? (webAccount ? EntrarContactSignIn : DefaultContactSignIn)
  return <Window {...props} />
}
