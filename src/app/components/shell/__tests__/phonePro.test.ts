// VAR-60 — the phone shell of the professional's and the account's pages:
// which pages wear it, what its header says, and where "back" goes.
import { describe, it, expect } from 'vitest'
import { phoneProFrame } from '../phonePro'

const member = { kind: 'member', inmId: 'a', inmName: 'Sol del Norte', logoKey: null, role: 'admin' } as const
const independent = { kind: 'independent' } as const
const person = { kind: 'person' } as const

describe('phoneProFrame', () => {
  it('wears the drawn shell only on the pages this item draws', () => {
    for (const p of ['/app', '/app/negocio', '/app/listings', '/app/grupos', '/app/grupos/g1', '/app/analitica', '/app/inmobiliaria/equipo', '/app/pagina', '/app/pagina/editar', '/app/notificaciones', '/app/realtor-registration']) {
      expect(phoneProFrame(p, member), p).not.toBeNull()
    }
    for (const p of ['/app/profile', '/app/payments', '/app/leads', '/app/listings/new', '/app/analitica/informes', '/app/equipo-oqupa']) {
      expect(phoneProFrame(p, member), p).toBeNull()
    }
  })
  it('a member goes back to her inmobiliaria, labelled with its name', () => {
    expect(phoneProFrame('/app/listings', member)?.back).toEqual({ label: 'Sol del Norte', to: '/app/negocio' })
    expect(phoneProFrame('/app/inmobiliaria/equipo', member)?.back).toEqual({ label: 'Sol del Norte', to: '/app/negocio' })
    expect(phoneProFrame('/app', member)?.back).toEqual({ label: 'Sol del Norte', to: '/app/negocio' })
  })
  it('anyone else goes back to Tú', () => {
    expect(phoneProFrame('/app/analitica', independent)?.back).toEqual({ label: 'Tú', to: '/app/profile' })
    expect(phoneProFrame('/app/analitica', person)?.back).toEqual({ label: 'Tú', to: '/app/profile' })
  })
  it('the home pages show the logo, not a back link', () => {
    expect(phoneProFrame('/app/negocio', member)?.back).toBeNull()
    expect(phoneProFrame('/app/notificaciones', member)?.back).toBeNull()
    expect(phoneProFrame('/app', person)?.back).toBeNull()
  })
  it('Negocio draws its own heading, Soy asesor its own whole frame', () => {
    expect(phoneProFrame('/app/negocio', member)?.title).toBe(false)
    expect(phoneProFrame('/app/listings', member)?.title).toBe(true)
    expect(phoneProFrame('/app/realtor-registration', member)).toEqual({ own: true, back: null, title: false, tabs: false })
  })
  it('only Notificaciones leaves the Tú tab unlit', () => {
    expect(phoneProFrame('/app/notificaciones', member)?.tuActive).toBe(false)
    expect(phoneProFrame('/app/listings', member)?.tuActive).toBe(true)
  })
})
