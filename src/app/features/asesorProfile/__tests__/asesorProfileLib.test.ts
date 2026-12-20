import { describe, it, expect } from 'vitest'
import {
  ABOUT_MAX, W, aboutLength, aboutOutcome, clampAbout, joinName, maskedPhone, normalizeAbout, profileNameErrors, publishedAbout, splitName,
} from '../lib/asesorProfileLib'

describe('«Sobre mí» counting', () => {
  it('counts letters as a person does (an emoji is one)', () => {
    expect(aboutLength('hola')).toBe(4)
    expect(aboutLength('👍🏽'.repeat(3))).toBe(3)
  })
  it('typing stops at 300 letters', () => {
    expect(aboutLength(clampAbout('a'.repeat(400)))).toBe(ABOUT_MAX)
    expect(aboutLength(clampAbout('🏠'.repeat(300)))).toBe(300)
    expect(clampAbout('corto')).toBe('corto')
  })
  it('sends line breaks plain and the ends trimmed', () => {
    expect(normalizeAbout('  uno\r\ndos \r')).toBe('uno\ndos')
  })
  it('shows a published text only when it is one the server publishes', () => {
    expect(publishedAbout(' Vendo casas. ')).toBe('Vendo casas.')
    expect(publishedAbout('   ')).toBeNull()
    expect(publishedAbout(null)).toBeNull()
    expect(publishedAbout(42)).toBeNull()
    expect(publishedAbout('a'.repeat(301))).toBeNull()
    expect(publishedAbout('a'.repeat(2401))).toBeNull()
  })
})

describe('what the server answered', () => {
  it('saved, with the text it kept (or none)', () => {
    expect(aboutOutcome({ ok: true, about: 'Hola' }, null)).toEqual({ kind: 'saved', about: 'Hola' })
    expect(aboutOutcome({ ok: true }, null)).toEqual({ kind: 'saved', about: null })
    expect(aboutOutcome({ ok: true, about: '  ' }, null)).toEqual({ kind: 'saved', about: null })
  })
  it('refused for a phone, an email or a link, and for too long', () => {
    const e = (reason: string) => ({ code: 'functions/invalid-argument', details: { reason } })
    expect(aboutOutcome(null, e('contact'))).toEqual({ kind: 'refused', reason: 'contact' })
    expect(aboutOutcome(null, e('too_long'))).toEqual({ kind: 'refused', reason: 'too_long' })
  })
  it('anything else is a failure, never the SDK words', () => {
    expect(aboutOutcome(null, { code: 'functions/unavailable' })).toEqual({ kind: 'failed' })
    expect(aboutOutcome(null, { code: 'functions/invalid-argument', details: { reason: 'off' } })).toEqual({ kind: 'failed' })
    expect(aboutOutcome(null, { code: 'functions/failed-precondition' })).toEqual({ kind: 'failed' })
    expect(aboutOutcome({ ok: false }, null)).toEqual({ kind: 'failed' })
    expect(aboutOutcome(undefined, null)).toEqual({ kind: 'failed' })
  })
})

describe('the name in four fields', () => {
  it('splits as Peru writes it', () => {
    expect(splitName('Miguel Ángel Castro Ruiz')).toEqual({ first: 'Miguel', others: 'Ángel', paternal: 'Castro', maternal: 'Ruiz' })
    expect(splitName('Miguel Castro')).toEqual({ first: 'Miguel', others: '', paternal: 'Castro', maternal: '' })
    expect(splitName('Ana')).toEqual({ first: 'Ana', others: '', paternal: '', maternal: '' })
    expect(splitName('Carlos de la Cruz Díaz')).toEqual({ first: 'Carlos', others: '', paternal: 'de la Cruz', maternal: 'Díaz' })
    expect(splitName(null)).toEqual({ first: '', others: '', paternal: '', maternal: '' })
  })
  it('joins back in order, skipping an empty part', () => {
    expect(joinName({ first: 'Miguel', others: '', paternal: 'Castro', maternal: 'Ruiz' }, false)).toBe('Miguel Castro Ruiz')
    expect(joinName({ first: 'Miguel', others: 'Ángel', paternal: 'Castro', maternal: 'Ruiz' }, true)).toBe('Miguel Ángel Castro')
  })
  it('asks for first name, paternal and (unless ticked) maternal surname', () => {
    const parts = { first: '', others: '', paternal: '', maternal: '' }
    expect(Object.keys(profileNameErrors(parts, false)).sort()).toEqual(['first', 'maternal', 'paternal'])
    expect(Object.keys(profileNameErrors(parts, true)).sort()).toEqual(['first', 'paternal'])
    expect(profileNameErrors({ first: 'Ana', others: '', paternal: 'Paz', maternal: '' }, true)).toEqual({})
  })
})

describe('words and phone', () => {
  it('the drawn words', () => {
    expect(W.aboutRefused).toBe('Sin teléfonos, correos, enlaces ni @. Los compradores te escriben desde tu perfil.')
    expect(W.worksIn(['Castilla'])).toBe('Trabaja en Castilla')
    expect(W.worksIn(['Castilla', 'Piura', 'Sullana'])).toBe('Trabaja en Castilla, Piura y Sullana')
    expect(W.mvcs('05112')).toBe('Registro MVCS N.º 05112')
  })
  it('masks the confirmed phone', () => {
    expect(maskedPhone('987654377')).toBe('+51 9** *** 377')
    expect(maskedPhone('+51 987 654 377')).toBe('+51 9** *** 377')
    expect(maskedPhone('987654377', '+51')).toBe('+51 9** *** 377')
    expect(maskedPhone('987654377', 'unitedStates')).toBeNull()
    expect(maskedPhone('12345')).toBeNull()
    expect(maskedPhone(undefined)).toBeNull()
  })
})
