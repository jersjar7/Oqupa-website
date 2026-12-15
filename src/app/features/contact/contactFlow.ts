// DISC-21 — the website's contact flow (board w-gate, w-phone1, w-phone2,
// w-contact), as pure decisions.
//
// NOT a security boundary. getListingContact on the server is the only lock:
// it refuses the number to a visitor, an unconfirmed email and an account with
// no phone linked, and records every disclosure (ADR-015) and the lead
// (LEAD-01). These functions only choose which window the person sees next.
import type { ContactDenialReason } from '@/services/contactService'

/** Off on production until `config/capabilities.switches.webContactFlow` is true. */
export const CONTACT_FLOW_SWITCH = 'webContactFlow'

export type ContactStep =
  /** A visitor: «Entra para contactar». */
  | 'sign-in'
  /** The account pipeline (/app/verify): an unconfirmed email or no name.
   *  The email link is never skipped, so this is not done over the listing. */
  | 'finish-account'
  /** «Tu celular» and the code, over the listing. */
  | 'phone'
  /** Everything done: ask the server for the number. */
  | 'contact'

export interface ContactAccountState {
  signedIn: boolean
  emailVerified: boolean
  hasName: boolean
  phoneVerified: boolean
  /** The server found no phone linked although our record says verified. */
  forcePhone?: boolean
}

export function contactStepFor(s: ContactAccountState): ContactStep {
  if (!s.signedIn) return 'sign-in'
  if (!s.emailVerified || !s.hasName) return 'finish-account'
  if (!s.phoneVerified || s.forcePhone) return 'phone'
  return 'contact'
}

/**
 * The server refused the number: which window opens. The server's reason
 * wins over our own record where they disagree; null when the refusal is not
 * something the person can fix by signing in or confirming (a toast instead).
 */
export function contactStepForDenial(reason: ContactDenialReason, s: ContactAccountState): ContactStep | null {
  switch (reason) {
    case 'needs-login':
      return 'sign-in'
    case 'needs-email-verification':
      return 'finish-account'
    case 'needs-phone-verification': {
      const step = contactStepFor({ ...s, phoneVerified: false })
      return step === 'contact' ? 'phone' : step
    }
    case 'needs-phone-reverification': {
      const step = contactStepFor({ ...s, forcePhone: true })
      return step === 'contact' ? 'phone' : step
    }
    default:
      return null
  }
}

/** The gate's words (board w-gate): the asesor by first name, else "al dueño". */
export function gateWords(offerer: { kind: 'owner' | 'asesor'; name: string }): { title: string; body: string } {
  const first = offerer.kind === 'asesor' && offerer.name !== 'Asesor' ? offerer.name.trim().split(/\s+/)[0] : null
  const whom = first ? `a ${first}` : offerer.kind === 'asesor' ? 'al asesor' : 'al dueño'
  return { title: 'Entra para contactar', body: `Confirma tu celular para escribirle ${whom}.` }
}

/** "Se abre WhatsApp con un mensaje listo: “Hola Lucía, vi tu propiedad en Oqupa…”" */
export function readyMessageLine(greeting: string): string {
  const cut = greeting.indexOf('Oqupa')
  const shown = cut >= 0 ? greeting.slice(0, cut + 'Oqupa'.length) : greeting
  return `Se abre WhatsApp con un mensaje listo: “${shown}…”`
}

const digitsOf = (phone: string) => phone.replace(/\D/g, '')

/** Opens WhatsApp on a phone (the app) — also what the QR holds. */
export function waMeUrl(phone: string, text: string): string {
  return `https://wa.me/${digitsOf(phone)}?text=${encodeURIComponent(text)}`
}

/** Opens the chat in WhatsApp Web on a computer, with the same message. */
export function whatsappWebUrl(phone: string, text: string): string {
  return `https://web.whatsapp.com/send?phone=${digitsOf(phone)}&text=${encodeURIComponent(text)}`
}
