// ACC-12 — the titular's hand-over in words (concept I9): who receives, what
// happens on day 7, who answers her publications. The server's rules.
import { describe, it, expect } from 'vitest'
import type { TeamMember } from '@/app/features/inmobiliaria/services/membershipService'
import { closeWords, deleteDayOf, heirChoices, heirWords, limaDateWords, nextAsesor, scheduledWords } from '../heirWords'

const T0 = Date.parse('2026-12-11T15:00:00Z') // 10:00 Lima
const m = (uid: string, name: string, role: 'admin' | 'asesor', attends: boolean, since: number, extra: Partial<TeamMember> = {}): TeamMember => ({
  uid, name, photoKey: null, role, attends, titular: false, defaultAssignee: false, since, ...extra,
})
const ADA = m('ada', 'Ada Ríos', 'admin', true, 1, { titular: true, defaultAssignee: true })
const LUCIA = m('lucia', 'Lucía Paredes', 'asesor', true, 5)
const ANDREA = m('andrea', 'Andrea Seminario', 'asesor', true, 3)
const CARLA = m('carla', 'Carla Zapata', 'admin', true, 4)
const DORA = m('dora', 'Dora Paz', 'admin', false, 2)

describe('the day', () => {
  it('a request on 11 December is deleted on 18 December (Lima)', () => {
    expect(limaDateWords(deleteDayOf(T0))).toBe('18 de diciembre')
    expect(limaDateWords(deleteDayOf(Date.parse('2026-12-12T04:30:00Z')))).toBe('18 de diciembre')
  })
})

describe('the choices', () => {
  it('everyone but her, administradores first, each by name', () => {
    expect(heirChoices([ADA, LUCIA, ANDREA, CARLA, DORA], 'ada').map((x) => x.uid)).toEqual(['carla', 'dora', 'andrea', 'lucia'])
  })
  it('her publications go to the default asesor, or the longest-serving who attends when it is her', () => {
    expect(nextAsesor([ADA, LUCIA, ANDREA], 'ada')?.uid).toBe('andrea')
    expect(nextAsesor([ADA, LUCIA, { ...ANDREA, defaultAssignee: false }, { ...LUCIA, uid: 'l2', defaultAssignee: true }], 'ada')?.uid).toBe('l2')
    expect(nextAsesor([ADA, DORA], 'ada')).toBeNull()
  })
})

describe('what she reads', () => {
  it('an administrador heir: at once', () => {
    const w = heirWords({ inmName: 'Sol del Norte', members: [ADA, CARLA, ANDREA], myUid: 'ada', heir: CARLA, nowMs: T0 })
    expect(w.button).toBe('Pasar a Carla y eliminar mi cuenta')
    expect(w.explain).toBe('Carla pasa a ser titular de Sol del Norte ahora y tu cuenta se elimina enseguida; tus publicaciones pasan a Andrea Seminario. Las publicaciones de Sol del Norte siguen con Sol del Norte.')
  })
  it('anyone else: 7 days, then the longest-serving administrador', () => {
    const w = heirWords({ inmName: 'Sol del Norte', members: [ADA, LUCIA, ANDREA, CARLA, DORA], myUid: 'ada', heir: LUCIA, nowMs: T0 })
    expect(w.button).toBe('Pasar a Lucía y eliminar mi cuenta')
    expect(w.explain).toBe('Lucía tiene 7 días para aceptar y confirmar el RUC. Hasta entonces todo sigue igual. Tu cuenta se elimina cuando Lucía acepte, o el 18 de diciembre si no acepta; ese día tus publicaciones pasan a Andrea Seminario. Si Lucía no acepta, Dora Paz pasa a ser titular.')
  })
  it('anyone else with no administrador left: sin titular, said plainly', () => {
    const w = heirWords({ inmName: 'Sol del Norte', members: [ADA, LUCIA, ANDREA], myUid: 'ada', heir: LUCIA, nowMs: T0 })
    expect(w.explain).toMatch(/Si Lucía no acepta, Sol del Norte queda sin titular: sigue funcionando, pero nadie puede unirse y el plan no se renovará\.$/)
  })
  it('the last member closes', () => {
    expect(closeWords('Sol del Norte').button).toBe('Cerrar inmobiliaria y eliminar mi cuenta')
  })
  it('after a hand-over that waits', () => {
    expect(scheduledWords('Lucía Paredes', deleteDayOf(T0))).toBe('Listo. Lucía tiene hasta el 18 de diciembre para aceptar. Tu cuenta se elimina cuando Lucía acepte, o el 18 de diciembre si no acepta.')
  })
})
