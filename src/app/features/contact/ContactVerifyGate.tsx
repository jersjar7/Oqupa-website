// ONB-04 — w-verifygate (concept C61): Contactar with the email not yet
// confirmed. «Confirma tu correo» over the listing, in DISC-11's Entrar window
// (step 3 of ONB-03's Crear cuenta with the gate's words: REENVIAR CORREO,
// Cámbialo). It moves on only when Firebase says the email is confirmed —
// email confirmation is never skipped — and then the listing carries on: the
// server is asked again, and «Tu celular» opens over the listing.
//
// The seam is the same shape as signInSeam's: opened once per opening, closed
// with the listing; the window's close says what happened.
import { useEffect, useRef } from 'react'
import { useEntrarStore } from '@/app/features/entrar/entrarStore'
import { CONTACT_STATES_COPY } from './contactPathStates'

export default function ContactVerifyGate({
  open,
  returnTo,
  onConfirmed,
  onClose,
}: {
  open: boolean
  /** "/property/{id}#contactar": where a sign-in inside the window comes back to. */
  returnTo: string
  /** Firebase says the email is confirmed (the window closed as signed in). */
  onConfirmed: () => void
  /** Closed any other way: dismissed, or off to the account steps. */
  onClose: () => void
}) {
  const isOpen = useEntrarStore((s) => s.isOpen)
  const wasOpen = useRef(false)
  const opened = useRef(false)
  const callbacks = useRef({ onConfirmed, onClose })
  callbacks.current = { onConfirmed, onClose }

  useEffect(() => {
    if (open && !wasOpen.current) {
      opened.current = true
      useEntrarStore.getState().openEntrarAt(
        { view: 'verify-gate' },
        { title: CONTACT_STATES_COPY.gateTitle, body: '', returnTo },
      )
    } else if (!open && opened.current) {
      // Withdrawn by the page (another listing, another person): the window goes too.
      opened.current = false
      useEntrarStore.getState().closeEntrar()
    }
    wasOpen.current = open
  }, [open, returnTo])

  useEffect(() => {
    const store = useEntrarStore.getState()
    if (!opened.current || store.isOpen) return
    opened.current = false
    // Only a confirmed email staying on the listing carries on; one sent
    // through the steps (/app/verify) comes back with #contactar and asks then.
    if (store.lastClose === 'signed-in') callbacks.current.onConfirmed()
    else callbacks.current.onClose()
  }, [isOpen])

  // Leaving the listing with the window up closes it.
  useEffect(() => () => {
    if (opened.current) useEntrarStore.getState().closeEntrar()
  }, [])

  return null
}
