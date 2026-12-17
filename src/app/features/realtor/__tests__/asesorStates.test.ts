// PRO-13 — which of the three drawn screens an approved asesor sees on Soy
// asesor (concept C74–C76): «Ya eres asesor en Oqupa», the Gratis
// inmobiliaria with no free place yet, or the request closed after 7 days.
// Anything not drawn (a member, a request with a free place) keeps the page as
// it was. Names are made up.
import { describe, it, expect } from 'vitest'
import { asesorScreen } from '../asesorStates'

const DEC24 = Date.parse('2026-12-24T17:00:00Z')
const req = (noPlace: boolean) => ({ inmName: 'Tangarará', expiresAt: DEC24, noPlace })

describe('asesorScreen', () => {
  it('nothing known about memberships (joining off, a failed read): «Ya eres asesor»', () => {
    expect(asesorScreen(null)).toEqual({ kind: 'ok' })
  })

  it('no membership, no request, nothing closed: «Ya eres asesor»', () => {
    expect(asesorScreen({ member: null, request: null, closed: null })).toEqual({ kind: 'ok' })
  })

  it('a request to a Gratis inmobiliaria with no place: open until its day', () => {
    expect(asesorScreen({ member: null, request: req(true), closed: null }))
      .toEqual({ kind: 'noplace', inmName: 'Tangarará', until: DEC24 })
  })

  it('a request that only waits for a yes is not drawn here: the page as before', () => {
    expect(asesorScreen({ member: null, request: req(false), closed: null })).toEqual({ kind: 'legacy' })
  })

  it('a member of an inmobiliaria: the page as before', () => {
    const member = { inmId: 'inm1', name: 'Tangarará', admin: false, attends: true, titular: false }
    expect(asesorScreen({ member, request: null, closed: null })).toEqual({ kind: 'legacy' })
  })

  it('his last request closed: the closed screen with its day', () => {
    expect(asesorScreen({ member: null, request: null, closed: { inmName: 'Tangarará', closedAt: DEC24 } }))
      .toEqual({ kind: 'closed', inmName: 'Tangarará', closedAt: DEC24 })
  })

  it('a name the server left empty reads «La inmobiliaria»', () => {
    expect(asesorScreen({ member: null, request: { inmName: '', expiresAt: DEC24, noPlace: true }, closed: null }))
      .toEqual({ kind: 'noplace', inmName: 'La inmobiliaria', until: DEC24 })
  })
})
