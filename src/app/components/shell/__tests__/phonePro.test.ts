// VAR-60 — the phone shell of the professional's and the account's pages:
// which pages wear it, what its header says, and where "back" goes.
import { describe, it, expect } from 'vitest'
import { phoneProFrame } from '../phonePro'

const member = { kind: 'member', inmId: 'a', inmName: 'Sol del Norte', logoKey: null, role: 'admin' } as const
const independent = { kind: 'independent' } as const
const person = { kind: 'person' } as const

describe('phoneProFrame', () => {
  it('wears the drawn shell only on the pages this item draws', () => {
    for (const p of ['/app', '/app/negocio', '/app/listings', '/app/grupos', '/app/grupos/g1', '/app/analitica', '/app/inmobiliaria/equipo', '/app/pagina', '/app/pagina/editar', '/app/notificaciones']) {
      expect(phoneProFrame(p, member), p).not.toBeNull()
    }
    for (const p of ['/app/profile', '/app/payments', '/app/leads', '/app/listings/new', '/app/analitica/informes', '/app/equipo-oqupa', '/app/realtor-registration']) {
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
  it('Negocio draws its own heading', () => {
    expect(phoneProFrame('/app/negocio', member)?.title).toBe(false)
    expect(phoneProFrame('/app/listings', member)?.title).toBe(true)
  })
  it('only Notificaciones leaves the Tú tab unlit', () => {
    expect(phoneProFrame('/app/notificaciones', member)?.tuActive).toBe(false)
    expect(phoneProFrame('/app/listings', member)?.tuActive).toBe(true)
  })
})

describe('STU-UX-NAV: Estudio IA wears the same phone frame (m-w-ea-crear, m-w-ea-progreso)', () => {
  it('«← Sol del Norte» back to her inmobiliaria, the app\'s five tabs, and the page draws its own title', () => {
    for (const p of ['/app/estudio', '/app/estudio/proyectos', '/app/estudio/proyectos/p1', '/app/estudio/comprar', '/app/estudio/movimientos']) {
      expect(phoneProFrame(p, member), p).toEqual({ back: { label: 'Sol del Norte', to: '/app/negocio' }, title: false, tabs: true, tuActive: true })
    }
    // The request steps and the progress screen pin their own action bar and draw no tabs (m-w-z-ea-fotos-ok, m-w-z-ea-v-opciones, m-w-ea-progreso).
    for (const p of ['/app/estudio/video/vr_1', '/app/estudio/video/vr_1/opciones', '/app/estudio/creando/p1/j1']) {
      expect(phoneProFrame(p, member), p).toEqual({ back: { label: 'Sol del Norte', to: '/app/negocio' }, title: false, tabs: false, tuActive: true })
    }
    expect(phoneProFrame('/app/estudio', independent)?.back).toEqual({ label: 'Tú', to: '/app/profile' })
    expect(phoneProFrame('/app/estudiox', member)).toBeNull()
  })
})
