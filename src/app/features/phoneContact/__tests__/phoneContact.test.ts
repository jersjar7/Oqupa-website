import { describe, it, expect } from 'vitest'
import { PHONE_CONTACT_SWITCH, drawnGateBody, drawnReadyLine } from '../phoneContact'

// VAR-08 — the drawn words of contacting at phone width (m-w-gate, m-w-contact).
describe('phoneContact words', () => {
  it('the switch has its own name', () => {
    expect(PHONE_CONTACT_SWITCH).toBe('phoneContact')
  })

  it('the gate names the asesor by first name, as drawn', () => {
    expect(drawnGateBody({ kind: 'asesor', name: 'Lucía Paredes' })).toBe('Así Lucía sabe quién le escribe. Tu número nunca aparece en público.')
  })

  it('an unnamed asesor and an owner read as the desktop gate does', () => {
    expect(drawnGateBody({ kind: 'asesor', name: 'Asesor' })).toBe('Así el asesor sabe quién le escribe. Tu número nunca aparece en público.')
    expect(drawnGateBody({ kind: 'owner', name: 'Dueño directo' })).toBe('Así el dueño sabe quién le escribe. Tu número nunca aparece en público.')
  })

  it('the contact sheet says WhatsApp opens with the message ready, cut at Oqupa', () => {
    expect(drawnReadyLine('Hola Lucía, vi tu propiedad en Oqupa: Casa en Castilla por US$ 1,200.')).toBe(
      'WhatsApp se abre con un mensaje listo: “Hola Lucía, vi tu propiedad en Oqupa…”',
    )
  })
})
