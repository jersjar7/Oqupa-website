// DISC-11 — the pure rules behind the website account.
import { describe, it, expect } from 'vitest'
import { landingAfterEntrar, deleteAccountLines, WEB_ACCOUNT_SWITCH, workDoors } from '../webAccount'

describe('the switch', () => {
  it('has one name, read from config/capabilities', () => {
    expect(WEB_ACCOUNT_SWITCH).toBe('webAccount')
  })
})

describe('after Entrar', () => {
  const done = { emailVerified: true }
  const profile = { name: 'Carla Zapata', isPhoneVerified: true }
  it('a finished account stays on the page it was on', () => {
    expect(landingAfterEntrar(done, profile)).toBe('stay')
  })
  it('email not confirmed: the pipeline, never skipped', () => {
    expect(landingAfterEntrar({ emailVerified: false }, profile)).toBe('verify')
  })
  it('no confirmed phone: the pipeline', () => {
    expect(landingAfterEntrar(done, { ...profile, isPhoneVerified: false })).toBe('verify')
  })
  it('no name: the pipeline', () => {
    expect(landingAfterEntrar(done, { ...profile, name: '  ' })).toBe('verify')
  })
  it('no profile at all: the pipeline (it repairs or asks)', () => {
    expect(landingAfterEntrar(done, null)).toBe('verify')
  })
  it('DISC-21, from the contact gate: no phone stays — the listing asks for it', () => {
    expect(landingAfterEntrar(done, { ...profile, isPhoneVerified: false }, { phoneOverPage: true })).toBe('stay')
  })
  it('DISC-21, from the contact gate: email and name still go through the steps', () => {
    expect(landingAfterEntrar({ emailVerified: false }, { ...profile, isPhoneVerified: false }, { phoneOverPage: true })).toBe('verify')
    expect(landingAfterEntrar(done, { name: '', isPhoneVerified: false }, { phoneOverPage: true })).toBe('verify')
  })
})

describe('the two doors into business', () => {
  it('a buyer sees both', () => {
    expect(workDoors({ kind: 'person' }, false).map((d) => d.id)).toEqual(['asesor', 'negocio'])
  })
  it('a verified asesor is one already: only Oqupa Negocio', () => {
    expect(workDoors({ kind: 'independent' }, true).map((d) => d.id)).toEqual(['negocio'])
    expect(workDoors(null, true).map((d) => d.id)).toEqual(['negocio'])
  })
  it('a member of an inmobiliaria has her Negocio: no doors', () => {
    expect(workDoors({ kind: 'member', inmId: 'i', inmName: 'Sol', logoKey: null, role: 'asesor' }, true)).toEqual([])
  })
  it('the words and where they go', () => {
    const [asesor, negocio] = workDoors({ kind: 'person' }, false)
    expect(asesor).toMatchObject({ label: 'Soy asesor', to: '/app/realtor-registration' })
    expect(negocio).toMatchObject({ label: 'Oqupa Negocio para inmobiliarias', to: '/app/inmobiliaria/crear' })
  })
})

describe('Eliminar la cuenta: what goes and what stays', () => {
  it('everyone: the same lists as the app', () => {
    const l = deleteAccountLines({ kind: 'person' }, false)
    expect(l.goes).toEqual(['Tu perfil y tu cuenta', 'Las propiedades publicadas a tu nombre', 'Tus guardados y a quién sigues'])
    expect(l.stays).toEqual(['Algunos datos se guardan el tiempo que exige la ley.'])
    expect(l.handOver).toBeNull()
  })
  it('a member who is not the titular: what she published as the inmobiliaria stays with it', () => {
    const l = deleteAccountLines({ kind: 'member', inmId: 'i', inmName: 'Sol del Norte', logoKey: null, role: 'asesor' }, false)
    expect(l.stays[0]).toBe('Lo publicado como Sol del Norte sigue con Sol del Norte')
    expect(l.handOver).toBeNull()
  })
  it('the titular: the hand-over rule, in one line', () => {
    const l = deleteAccountLines({ kind: 'member', inmId: 'i', inmName: 'Sol del Norte', logoKey: null, role: 'admin' }, true)
    expect(l.handOver).toBe('Eres titular de Sol del Norte: antes, pásala a otra persona escribiéndonos desde Ayuda; si no, sus publicaciones se retiran con tu cuenta.')
    // Never promise the titular that the company listings stay: today they go with her.
    expect(l.stays.join(' ')).not.toMatch(/sigue con/)
  })
})

// Hostile review round 1, M3: an unknown answer is never read as "not titular".
describe('Eliminar la cuenta when the inmobiliaria cannot be read', () => {
  const RULE = 'antes, pásala a otra persona escribiéndonos desde Ayuda; si no, sus publicaciones se retiran con tu cuenta.'
  it('her inmobiliaria unknown: the rule as a condition', () => {
    const l = deleteAccountLines('unknown', false)
    expect(l.handOver).toBe(`Si eres titular de una inmobiliaria, ${RULE}`)
    expect(l.stays).toEqual(['Algunos datos se guardan el tiempo que exige la ley.'])
  })
  it('an administrator whose titularity is unknown: the rule for her inmobiliaria, nothing promised', () => {
    const l = deleteAccountLines({ kind: 'member', inmId: 'i', inmName: 'Sol del Norte', logoKey: null, role: 'admin' }, 'unknown')
    expect(l.handOver).toBe(`Si eres titular de Sol del Norte, ${RULE}`)
    expect(l.stays.join(' ')).not.toMatch(/sigue con/)
  })
})
