// NEG-13 (ADR-086): one person, one account, no switcher. What the website
// shows for the account comes only from what the person is today.
import { describe, it, expect, vi, beforeEach } from 'vitest'

const st = vi.hoisted(() => ({
  access: null as { inmId: string; admin: boolean } | null,
  inm: null as Record<string, unknown> | null,
  membership: undefined as Record<string, unknown> | null | undefined,
  fail: false,
}))
vi.mock('@/lib/firebase', () => ({ db: {} }))
// u1's lock names st.access.inmId; her membership there is active with that role
// (unless st.membership overrides it); the inmobiliaria is st.inm.
vi.mock('firebase/firestore', () => ({
  doc: (_db: unknown, ...path: string[]) => path.join('/'),
  getDoc: async (path: string) => {
    if (st.fail) throw new Error('offline')
    const snap = (d: Record<string, unknown> | null) => ({ exists: () => d !== null, data: () => d })
    if (path === 'personMemberships/u1') return snap(st.access ? { activeInmId: st.access.inmId } : null)
    if (path === `memberships/${st.access?.inmId}_u1`) {
      // The rules read a field of the document, so a missing one is refused, not "not found".
      if (st.membership === null) throw Object.assign(new Error('denied'), { code: 'permission-denied' })
      if (st.membership !== undefined) return snap(st.membership)
      return snap({ inmId: st.access?.inmId, uid: 'u1', state: 'active', role: st.access?.admin ? 'admin' : 'asesor' })
    }
    if (path === `inmobiliarias/${st.access?.inmId}`) return snap(st.inm)
    throw new Error(`unexpected read ${path}`)
  },
}))

const {
  deriveAccountContext, readMembership, accountHeader, personSubtitle, hasNegocio, ACCOUNT_SWITCH,
} = await import('../accountContext')

const member = (role: 'admin' | 'asesor') =>
  deriveAccountContext({ inmId: 'sol1', inmName: 'Sol del Norte', logoKey: 'logos/sol.webp', role }, true)

describe('deriveAccountContext', () => {
  it('an active member is the inmobiliaria, whatever else she is', () => {
    expect(member('admin')).toEqual({ kind: 'member', inmId: 'sol1', inmName: 'Sol del Norte', logoKey: 'logos/sol.webp', role: 'admin' })
    expect(deriveAccountContext({ inmId: 'sol1', inmName: 'Sol del Norte', logoKey: null, role: 'asesor' }, false).kind).toBe('member')
  })
  it('a verified asesor with no inmobiliaria is independent', () => {
    expect(deriveAccountContext(null, true)).toEqual({ kind: 'independent' })
  })
  it('everyone else is just the person (a buyer, a dueño directo)', () => {
    expect(deriveAccountContext(null, false)).toEqual({ kind: 'person' })
  })
})

describe('what the screens say', () => {
  const carla = { name: 'Carla Zapata', photoUrl: 'https://x/carla.webp' }
  it('the Negocio header names the inmobiliaria and the role', () => {
    const h = accountHeader(member('admin'), carla)
    expect(h).toMatchObject({ name: 'Sol del Norte', role: 'Administrador', personal: false })
    expect(h?.logoUrl).toContain('logos/sol.webp')
    expect(accountHeader(member('asesor'), carla)).toMatchObject({ name: 'Sol del Norte', role: 'Asesor' })
  })
  it('an inmobiliaria with no logo shows its initials (no url)', () => {
    const h = accountHeader(deriveAccountContext({ inmId: 'a', inmName: 'Casa Piura', logoKey: null, role: 'asesor' }, false), carla)
    expect(h?.logoUrl).toBeUndefined()
  })
  it('an Apple account with a blank name is never a nameless header', () => {
    expect(accountHeader({ kind: 'independent' }, { name: '   ' })).toBeNull()
  })
  it('the independent asesor is named with his own photo', () => {
    expect(accountHeader({ kind: 'independent' }, carla)).toEqual({ name: 'Carla Zapata', role: 'Asesor independiente', logoUrl: 'https://x/carla.webp', personal: true })
  })
  it('a person has no Negocio header and no Negocio', () => {
    expect(accountHeader({ kind: 'person' }, carla)).toBeNull()
    expect(hasNegocio({ kind: 'person' })).toBe(false)
    expect(hasNegocio({ kind: 'independent' })).toBe(true)
    expect(hasNegocio(member('asesor'))).toBe(true)
  })
  it('the avatar menu says who she is, never offering another account', () => {
    expect(personSubtitle(member('admin'))).toBe('Administrador de Sol del Norte')
    expect(personSubtitle(member('asesor'))).toBe('Asesor de Sol del Norte')
    expect(personSubtitle({ kind: 'independent' })).toBe('Asesor independiente')
    expect(personSubtitle({ kind: 'person' })).toBeUndefined()
  })
  it('follows the inmobiliarias switch (off on production)', () => {
    expect(ACCOUNT_SWITCH).toBe('inmobiliarias')
  })
})

describe('readMembership', () => {
  beforeEach(() => { st.access = null; st.inm = null; st.membership = undefined; st.fail = false })

  it('no lock, or a lock that names no active membership: not a member', async () => {
    expect(await readMembership('u1')).toBeNull()
  })
  it('a live lock and an open inmobiliaria: her company, her role', async () => {
    st.access = { inmId: 'sol1', admin: false }
    st.inm = { name: 'Sol del Norte', logoKey: 'logos/sol.webp', status: 'active' }
    expect(await readMembership('u1')).toEqual({ inmId: 'sol1', inmName: 'Sol del Norte', logoKey: 'logos/sol.webp', role: 'asesor' })
    st.access = { inmId: 'sol1', admin: true }
    st.inm = { name: 'Sol del Norte', status: 'sin_titular' }
    expect(await readMembership('u1')).toEqual({ inmId: 'sol1', inmName: 'Sol del Norte', logoKey: null, role: 'admin' })
  })
  it('a closed, missing or nameless inmobiliaria is not shown as hers', async () => {
    st.access = { inmId: 'sol1', admin: true }
    st.inm = { name: 'Sol del Norte', status: 'closed' }
    expect(await readMembership('u1')).toBeNull()
    st.inm = null
    expect(await readMembership('u1')).toBeNull()
    st.inm = { name: '   ', status: 'active' }
    expect(await readMembership('u1')).toBeNull()
  })
  it('a failed read is an error, never "not a member" (so she is never called independent)', async () => {
    st.access = { inmId: 'sol1', admin: true }
    st.fail = true
    expect(await readMembership('u1')).toBe('error')
  })
  it('a lock whose membership is not active, or is someone else\'s, is not a member', async () => {
    st.access = { inmId: 'sol1', admin: true }
    st.inm = { name: 'Sol del Norte', status: 'active' }
    st.membership = { inmId: 'sol1', uid: 'u1', state: 'removed', role: 'admin' }
    expect(await readMembership('u1')).toBeNull()
    st.membership = { inmId: 'sol1', uid: 'u2', state: 'active', role: 'admin' }
    expect(await readMembership('u1')).toBeNull()
    st.membership = null
    expect(await readMembership('u1')).toBeNull()
  })
  it('a malformed lock names nothing (ids are letters and digits, as the server reads them)', async () => {
    for (const bad of ['a/b', 'a-b', 'a_b', 'x'.repeat(121)]) {
      st.access = { inmId: bad, admin: false }
      expect(await readMembership('u1')).toBeNull()
    }
  })
  it('a stale lock whose membership is gone (refused by the rules) is not a member, not an error', async () => {
    st.access = { inmId: 'sol1', admin: true }
    st.membership = null
    expect(await readMembership('u1')).toBeNull()
  })
  it('a logo key that is not a string is dropped', async () => {
    st.access = { inmId: 'sol1', admin: false }
    st.inm = { name: 'Sol del Norte', status: 'active', logoKey: 42 }
    expect(await readMembership('u1')).toMatchObject({ logoKey: null })
  })
})
