import { describe, it, expect } from 'vitest'
import {
  CONTACT_FLOW_SWITCH,
  contactStepFor,
  contactStepForDenial,
  gateWords,
  readyMessageLine,
  whatsappWebUrl,
  waMeUrl,
} from '../contactFlow'

// DISC-21: the website's contact flow, as pure decisions.
// The server (getListingContact) stays the only lock; these only choose
// which window the person sees next.

const READY = { signedIn: true, emailVerified: true, hasName: true, phoneVerified: true }

describe('the switch', () => {
  it('has one name, off unless the project document says true', () => {
    expect(CONTACT_FLOW_SWITCH).toBe('webContactFlow')
  })
})

describe('contactStepFor — what the person still owes before contacting', () => {
  it('a visitor signs in first', () => {
    expect(contactStepFor({ ...READY, signedIn: false })).toBe('sign-in')
  })
  it('an unconfirmed email is never skipped: the account pipeline, not the phone window', () => {
    expect(contactStepFor({ ...READY, emailVerified: false, phoneVerified: false })).toBe('finish-account')
    expect(contactStepFor({ ...READY, emailVerified: false })).toBe('finish-account')
  })
  it('no name yet: the pipeline asks it', () => {
    expect(contactStepFor({ ...READY, hasName: false, phoneVerified: false })).toBe('finish-account')
  })
  it('email confirmed and a name, no phone: the phone window over the listing', () => {
    expect(contactStepFor({ ...READY, phoneVerified: false })).toBe('phone')
  })
  it('our record says verified but the server found no phone: the phone window again', () => {
    expect(contactStepFor({ ...READY, forcePhone: true })).toBe('phone')
  })
  it('everything done: the contact window', () => {
    expect(contactStepFor(READY)).toBe('contact')
  })
})

describe('contactStepForDenial — the server refused; what opens', () => {
  it('needs-login opens sign-in', () => {
    expect(contactStepForDenial('needs-login', { ...READY, signedIn: false })).toBe('sign-in')
  })
  it('needs-email-verification always goes to the pipeline, whatever our record says', () => {
    expect(contactStepForDenial('needs-email-verification', READY)).toBe('finish-account')
  })
  it('needs-phone-verification opens the phone window when the email is done', () => {
    expect(contactStepForDenial('needs-phone-verification', { ...READY, phoneVerified: false })).toBe('phone')
  })
  it('needs-phone-verification with the email still unconfirmed goes to the pipeline', () => {
    expect(contactStepForDenial('needs-phone-verification', { ...READY, emailVerified: false, phoneVerified: false })).toBe('finish-account')
  })
  it('needs-phone-reverification opens the phone window even though our record says verified', () => {
    expect(contactStepForDenial('needs-phone-reverification', READY)).toBe('phone')
  })
  it('a server that says "sign in" to a signed-in person sends them to sign in again, not into a loop', () => {
    expect(contactStepForDenial('needs-login', READY)).toBe('sign-in')
  })
  it('anything else is not a gate', () => {
    expect(contactStepForDenial('rate-limited', READY)).toBeNull()
    expect(contactStepForDenial('listing-not-available', READY)).toBeNull()
    expect(contactStepForDenial('profile-incomplete', READY)).toBeNull()
  })
})

describe('words', () => {
  it('the gate names an asesor by first name', () => {
    expect(gateWords({ kind: 'asesor', name: 'Lucía Paredes' })).toEqual({
      title: 'Entra para contactar',
      body: 'Confirma tu celular para escribirle a Lucía.',
    })
  })
  it('an owner listing says "al dueño"', () => {
    expect(gateWords({ kind: 'owner', name: 'Dueño directo' }).body).toBe('Confirma tu celular para escribirle al dueño.')
  })
  it('an asesor with no name says "al asesor"', () => {
    expect(gateWords({ kind: 'asesor', name: 'Asesor' }).body).toBe('Confirma tu celular para escribirle al asesor.')
  })
  it('the ready message line quotes the greeting up to Oqupa', () => {
    expect(readyMessageLine('Hola Lucía, vi tu propiedad en Oqupa: Casa en Castilla por US$ 1,200. Me interesa obtener más información.'))
      .toBe('Se abre WhatsApp con un mensaje listo: “Hola Lucía, vi tu propiedad en Oqupa…”')
  })
})

describe('WhatsApp addresses', () => {
  it('wa.me with the digits only and the message encoded', () => {
    expect(waMeUrl('+51 912 345 678', 'Hola, vi tu casa')).toBe('https://wa.me/51912345678?text=Hola%2C%20vi%20tu%20casa')
  })
  it('WhatsApp Web opens the chat with the same message', () => {
    expect(whatsappWebUrl('+51 912 345 678', 'Hola, vi tu casa')).toBe('https://web.whatsapp.com/send?phone=51912345678&text=Hola%2C%20vi%20tu%20casa')
  })
})
