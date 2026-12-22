import { describe, expect, it } from 'vitest'
import { entrarUrl, safeReturnPath, resolveAuthDomain, tuRows } from '../phoneAccount'

describe('safeReturnPath', () => {
  it('keeps an address inside the site', () => {
    expect(safeReturnPath('/publicar')).toBe('/publicar')
    expect(safeReturnPath('/property/abc?x=1#contactar')).toBe('/property/abc?x=1#contactar')
  })
  it('refuses anything that could leave the site', () => {
    for (const bad of ['https://evil.example', '//evil.example', '/\\evil.example', 'javascript:alert(1)', '', null, undefined]) {
      expect(safeReturnPath(bad as string | null)).toBe('/tu')
    }
  })
  it('never sends someone back to the page they are leaving', () => {
    expect(safeReturnPath('/entrar')).toBe('/tu')
    expect(safeReturnPath('/entrar?volver=%2Fpublicar')).toBe('/tu')
    expect(safeReturnPath('/crear-cuenta')).toBe('/tu')
  })
})

describe('entrarUrl', () => {
  it('carries the way back', () => {
    expect(entrarUrl('/publicar')).toBe('/entrar?volver=%2Fpublicar')
  })
  it('drops an unsafe way back', () => {
    expect(entrarUrl('https://evil.example')).toBe('/entrar')
  })
})

describe('resolveAuthDomain', () => {
  it('uses the configured domain where nothing else is decided', () => {
    expect(resolveAuthDomain('oqupa-production.firebaseapp.com', 'oqupa.com')).toBe('oqupa-production.firebaseapp.com')
    expect(resolveAuthDomain('oqupa-staging.firebaseapp.com', 'localhost')).toBe('oqupa-staging.firebaseapp.com')
  })
  it('signs in through the staging site itself, so Google shows its own address', () => {
    expect(resolveAuthDomain('oqupa-staging.firebaseapp.com', 'oqupa-staging.web.app')).toBe('oqupa-staging.web.app')
  })
  it('does not touch production here (its domain change is a console step first)', () => {
    expect(resolveAuthDomain('oqupa-production.firebaseapp.com', 'www.oqupa.com')).toBe('oqupa-production.firebaseapp.com')
  })
})

describe('tuRows', () => {
  it('lists the drawn rows signed out', () => {
    expect(tuRows(false).map((r) => r.label)).toEqual(['Ayuda', 'Libro de Reclamaciones', 'Términos y privacidad', 'Cookies'])
  })
  it('lists the drawn rows signed in, Cerrar sesión last', () => {
    expect(tuRows(true).map((r) => r.label)).toEqual([
      'Propiedades a tu cargo', 'Notificaciones', 'Pagos', 'Ajustes', 'Ayuda', 'Libro de Reclamaciones', 'Términos y privacidad', 'Cookies',
    ])
  })
})
