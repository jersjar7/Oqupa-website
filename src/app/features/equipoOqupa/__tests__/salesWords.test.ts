// NEG-36 — the words of «Para contactar» (concept F11).
import { describe, it, expect } from 'vitest'
import { agoWord, emailButton, reasonWord, tabLabel, whatsappHref, whoLine } from '../sales/salesWords'

const DAY = 86_400_000
const NOW = Date.parse('2026-12-22T15:00:00Z')

describe('Para contactar words', () => {
  it('counts days in Lima: hoy, ayer, hace n días', () => {
    expect(agoWord(NOW - 3_600_000, NOW)).toBe('hoy')
    expect(agoWord(NOW - DAY, NOW)).toBe('ayer')
    expect(agoWord(NOW - 3 * DAY, NOW)).toBe('hace 3 días')
    expect(agoWord(null, NOW)).toBe('')
    // 02:00 Lima today is still «hoy» although it is yesterday in UTC terms of the same instant
    expect(agoWord(Date.parse('2026-12-22T08:00:00Z'), Date.parse('2026-12-23T04:00:00Z'))).toBe('hoy')
  })

  it('says why each agency is on the list, as drawn', () => {
    expect(reasonWord({ reason: { code: 'created_page' }, sinceMs: null }, NOW)).toBe('Creó su página, no activó Negocio')
    expect(reasonWord({ reason: { code: 'opened_checkout' }, sinceMs: NOW - 3 * DAY }, NOW)).toBe('Abrió la página de pago hace 3 días y no pagó')
    expect(reasonWord({ reason: { code: 'team', n: 2 }, sinceMs: null }, NOW)).toBe('2 asesores publican a su nombre')
    expect(reasonWord({ reason: { code: 'plan_ended' }, sinceMs: NOW }, NOW)).toBe('Su plan terminó')
    expect(reasonWord({ reason: { code: 'payment_failed' }, sinceMs: NOW }, NOW)).toBe('No pudimos cobrar su plan')
  })

  it('«Inmobiliaria · 42 propiedades»', () => {
    expect(whoLine({ listings: 42 })).toBe('Inmobiliaria · 42 propiedades')
    expect(whoLine({ listings: 1 })).toBe('Inmobiliaria · 1 propiedad')
    expect(whoLine({ listings: 0 })).toBe('Inmobiliaria · sin propiedades')
    expect(whoLine({ listings: null })).toBe('Inmobiliaria')
  })

  it('tabs carry their counts', () => {
    const counts = { new: 4, lapsed: 1, contacted: 1 }
    expect(tabLabel('new', counts)).toBe('Nuevas · 4')
    expect(tabLabel('lapsed', counts)).toBe('Dejaron de pagar · 1')
    expect(tabLabel('contacted', counts)).toBe('Ya contactadas · 1')
  })

  it('the email button: Enviar, Reenviar, and nothing at all for Dejaron de pagar', () => {
    expect(emailButton('send')).toEqual({ label: 'Enviar correo', enabled: true })
    expect(emailButton('resend')).toEqual({ label: 'Reenviar correo', enabled: true })
    expect(emailButton('sent')?.enabled).toBe(false)
    expect(emailButton('opted-out')?.enabled).toBe(false)
    expect(emailButton('no-email')?.enabled).toBe(false)
    expect(emailButton('none')).toBeNull()
  })

  it('WhatsApp opens the creator with the message ready', () => {
    const href = whatsappHref('51987654321', 'Sol del Norte')
    expect(href.startsWith('https://wa.me/51987654321?text=')).toBe(true)
    expect(decodeURIComponent(href.split('text=')[1] ?? '')).toContain('Sol del Norte')
  })
})
