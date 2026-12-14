// NEG-11 — "Dirección de tu página" (oqupa.com/<slug>). The server
// (oqupa/functions/lib/slugs.js) is the authority; these rules only let the
// form say what it will refuse before sending.
import { describe, it, expect } from 'vitest'
import { normalizeSlugInput, slugError, suggestSlug, SLUG_INVALID, SLUG_TAKEN } from '../pageAddress'

describe('suggestSlug — from the public name', () => {
  it.each([
    ['Sol del Norte', 'sol-del-norte'],
    ['Brisa del Valle Inmobiliaria', 'brisa-del-valle-inmobiliaria'],
    ['  Casas   Arena ', 'casas-arena'],
    ['Piñata & Compañía', 'pinata-compania'],
    ['Inmobiliaria Ñaño E.I.R.L.', 'inmobiliaria-nano-e-i-r-l'],
    ['Veintiséis de Octubre II', 'veintiseis-de-octubre-ii'],
  ])('%s → %s', (name, slug) => {
    expect(suggestSlug(name)).toBe(slug)
  })

  it('a long name is cut at a word, 40 characters at most', () => {
    const s = suggestSlug('Inmobiliaria de los Grandes Proyectos del Norte Peruano')
    expect(s.length).toBeLessThanOrEqual(40)
    expect(s).toBe('inmobiliaria-de-los-grandes-proyectos')
    expect(s.endsWith('-')).toBe(false)
  })

  it('one long word is cut at 40', () => {
    expect(suggestSlug('a'.repeat(60))).toBe('a'.repeat(40))
  })

  it('digits stay, but never 8 in a row', () => {
    expect(suggestSlug('Casa 2026')).toBe('casa-2026')
    expect(suggestSlug('Casa 12345678')).toBe('casa')
  })

  it('never more than 6 digits in all: a phone split in groups is left out', () => {
    expect(suggestSlug('Inmobiliaria 987 654 321')).toBe('inmobiliaria-987-654')
  })

  it('nothing usable: empty', () => {
    expect(suggestSlug('')).toBe('')
    expect(suggestSlug('¡¡!!')).toBe('')
  })
})

describe('normalizeSlugInput — what the box keeps while typing', () => {
  it.each([
    ['Sol Del Norte', 'sol-del-norte'],
    ['sol_del.norte', 'soldelnorte'],
    ['piñata', 'pinata'],
    ['sol--norte', 'sol--norte'],
    ['https://oqupa.com/sol', 'httpsoqupacomsol'],
  ])('%s → %s', (typed, kept) => {
    expect(normalizeSlugInput(typed)).toBe(kept)
  })

  it('never longer than 40', () => {
    expect(normalizeSlugInput('a'.repeat(50))).toHaveLength(40)
  })
})

describe('slugError', () => {
  it.each(['sol-del-norte', 'a1b', 'casa-2026', 'x'.repeat(40)])('%s is fine', (slug) => {
    expect(slugError(slug)).toBeNull()
  })

  it.each(['', 'ab', '-sol', 'sol-', 'sol--norte', '20999999906', 'casa-12345678', '2026', 'tel-987-654-321', 'dni-1234-5678'])('%s: the format line', (slug) => {
    expect(slugError(slug)).toBe(SLUG_INVALID)
  })

  it.each(['app', 'explorar', 'publicar', 'mapa', 'negocio', 'oqupa', 'casas-en-venta-en-piura'])('%s (reserved): taken', (slug) => {
    expect(slugError(slug)).toBe(SLUG_TAKEN)
  })

  it.each(['oqupa-oficial', '0qupa', 'admin-piura'])('%s (looks like Oqupa): taken', (slug) => {
    expect(slugError(slug)).toBe(SLUG_TAKEN)
  })

  it('says the same sentences as the server', () => {
    expect(SLUG_INVALID).toBe('Usa de 3 a 40 letras, números o guiones, sin espacios ni tildes.')
    expect(SLUG_TAKEN).toBe('Esa dirección ya está en uso. Prueba otra.')
  })
})
