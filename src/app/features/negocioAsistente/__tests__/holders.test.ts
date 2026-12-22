import { describe, it, expect, vi, beforeEach } from 'vitest'

const state = vi.hoisted(() => ({ docs: [] as Record<string, unknown>[], fail: false }))
vi.mock('firebase/firestore', () => ({
  collection: (_db: unknown, name: string) => name,
  where: (f: string, op: string, v: string) => ({ f, op, v }),
  query: (c: string, w: unknown) => ({ c, w }),
  getDocs: async () => {
    if (state.fail) throw new Error('permission-denied')
    return { forEach: (fn: (d: { data: () => Record<string, unknown> }) => void) => state.docs.forEach((d) => fn({ data: () => d })) }
  },
}))
vi.mock('@/lib/firebase', () => ({ db: {} }))

import { readAsistenteHolders } from '../holders'

beforeEach(() => { state.fail = false; state.docs = [] })

describe('NEG-29 — who already has la asistente (paid)', () => {
  it('lists only the asesores whose paid asistente is active: not a pilot one, not one that is ending or ended', async () => {
    state.docs = [
      { uid: 'a', state: 'active', source: 'stripe' },
      { uid: 'b', state: 'active', source: 'pilot' },
      { uid: 'c', state: 'ending', source: 'stripe' },
      { uid: 'd', state: 'ended', source: 'stripe' },
      { state: 'active', source: 'stripe' },
    ]
    expect(await readAsistenteHolders('inm1')).toEqual(['a'])
  })
  it('a refused read means nobody (the server preview is the truth)', async () => {
    state.fail = true
    expect(await readAsistenteHolders('inm1')).toEqual([])
  })
})
