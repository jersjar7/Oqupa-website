// ACT-CO: the two company queries are exactly the shapes the rules allow.
import { describe, it, expect, vi, beforeEach } from 'vitest'

const calls = vi.hoisted(() => ({ constraints: [] as unknown[] }))
const getDocs = vi.hoisted(() => vi.fn())
vi.mock('firebase/firestore', () => ({
  collection: (_db: unknown, path: string) => ({ path }),
  where: (field: string, op: string, value: unknown) => ({ type: 'where', field, op, value }),
  orderBy: (field: string, dir: string) => ({ type: 'orderBy', field, dir }),
  limit: (n: number) => ({ type: 'limit', n }),
  query: (_c: unknown, ...constraints: unknown[]) => { calls.constraints = constraints; return {} },
  getDocs: (q: unknown) => getDocs(q),
}))
vi.mock('@/lib/firebase', () => ({ db: {} }))

import { COMPANY_ACTIVITY_PAGE, fetchMyCompanyActivity, fetchTeamCompanyActivity } from '../companyActivityService'

const row = (id: string, over: Record<string, unknown> = {}) => ({
  id, data: () => ({ inmId: 'inmA', command: 'listing.editDetails', result: 'applied', actor: { kind: 'person', uid: 'u' }, ...over }),
})
beforeEach(() => { getDocs.mockReset(); calls.constraints = [] })

describe('company Actividad queries', () => {
  it("a member asks for her own rows: inmId + actor.uid, never the team's", async () => {
    getDocs.mockResolvedValue({ docs: [] })
    await fetchMyCompanyActivity('inmA', 'u')
    expect(calls.constraints).toEqual([
      { type: 'where', field: 'inmId', op: '==', value: 'inmA' },
      { type: 'where', field: 'actor.uid', op: '==', value: 'u' },
      { type: 'orderBy', field: 'at', dir: 'desc' },
      { type: 'limit', n: COMPANY_ACTIVITY_PAGE },
    ])
  })
  it('the administradora asks for the whole inmobiliaria', async () => {
    getDocs.mockResolvedValue({ docs: [] })
    await fetchTeamCompanyActivity('inmA')
    expect(calls.constraints).toEqual([
      { type: 'where', field: 'inmId', op: '==', value: 'inmA' },
      { type: 'orderBy', field: 'at', dir: 'desc' },
      { type: 'limit', n: COMPANY_ACTIVITY_PAGE },
    ])
  })
  it('keeps only edits: refused rows, other commands and personal rows are dropped', async () => {
    getDocs.mockResolvedValue({ docs: [row('a'), row('b', { result: 'refused' }), row('c', { command: 'membership.remove' }), row('d', { inmId: null })] })
    expect((await fetchTeamCompanyActivity('inmA')).map((e) => e.id)).toEqual(['a'])
  })
  it("never shows a row someone else made as hers, even if one slips through", async () => {
    getDocs.mockResolvedValue({ docs: [row('mine'), row('theirs', { actor: { kind: 'person', uid: 'other' } })] })
    expect((await fetchMyCompanyActivity('inmA', 'u')).map((e) => e.id)).toEqual(['mine'])
  })
  it('refuses to ask without the person or the inmobiliaria', async () => {
    await expect(fetchMyCompanyActivity('', 'u')).rejects.toThrow()
    await expect(fetchTeamCompanyActivity('')).rejects.toThrow()
  })
})
