import { describe, it, expect } from 'vitest'
import { LANDING56_NAV, fillMarkup, internalPath, isModifiedClick, publishTarget, showLanding56, wantsCalm, type CalmInputs } from '../landing56Logic'

const base: CalmInputs = { param: false, reducedMotion: false, saveData: false, shortScreen: false, gpu: 'Apple M2' }

describe('when `/` is the 3D landing', () => {
  it('only with the switch on, and only at /', () => {
    expect(showLanding56(true, '/')).toBe(true)
    expect(showLanding56(true, '/explorar')).toBe(false)
    expect(showLanding56(false, '/')).toBe(false)
    expect(showLanding56('loading', '/')).toBe(false)
  })
})

describe('the calm version (still pictures, no 3D)', () => {
  it('a normal device with a graphics chip gets the 3D', () => expect(wantsCalm(base)).toBe(false))
  it.each([
    ['?calma', { param: true }],
    ['reduced motion', { reducedMotion: true }],
    ['data saver', { saveData: true }],
    ['a phone on its side', { shortScreen: true }],
    ['no graphics chip', { gpu: null }],
    ['a software chip', { gpu: 'Google SwiftShader' }],
  ])('%s -> calm', (_n, change) => expect(wantsCalm({ ...base, ...change })).toBe(true))
})

describe('links', () => {
  it('only a website route is routed; sections, outside addresses and protocol-relative ones are not', () => {
    expect(internalPath('/explorar')).toBe('/explorar')
    expect(internalPath('/app/pagina')).toBe('/app/pagina')
    expect(internalPath('#planes')).toBeNull()
    expect(internalPath('https://oqupa.com/app')).toBeNull()
    expect(internalPath('//evil.example')).toBeNull()
    expect(internalPath(null)).toBeNull()
  })
  it('PUBLICAR: the wizard when signed in, the one sign-in screen otherwise', () => {
    expect(publishTarget(true)).toBe('/app/listings/new')
    expect(publishTarget(false)).toBe('/app/login')
  })
  it('a click with a modifier keeps the browser behaviour', () => {
    const e = { metaKey: false, ctrlKey: false, shiftKey: false, altKey: false, button: 0 }
    expect(isModifiedClick(e)).toBe(false)
    expect(isModifiedClick({ ...e, ctrlKey: true })).toBe(true)
    expect(isModifiedClick({ ...e, button: 1 })).toBe(true)
  })
  it('the top bar is the drawn one, and Explorar is the real map', () => {
    expect(LANDING56_NAV.map((l) => l.label)).toEqual(['Explorar', 'Tu marca', 'Negocio', 'Asistente IA', 'Planes'])
    expect(LANDING56_NAV[0]?.href).toBe('/explorar')
  })
})

describe('fillMarkup', () => {
  it('fills picture names and store addresses, leaves unknown ones alone', () => {
    expect(fillMarkup('<img src="@img/a.webp"><a href="{{X}}">', { 'a.webp': '/u/a.png' }, { X: 'https://s' })).toBe('<img src="/u/a.png"><a href="https://s">')
    expect(fillMarkup('@img/zz.webp {{Y}}', {}, {})).toBe('@img/zz.webp {{Y}}')
  })
})
