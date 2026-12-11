// F-03b: the website reads a person's own PERSONAL Actividad rows only. The
// rules (firestore.rules `match /activity/{eventId}`, behind the activityRead
// rules flag) allow exactly this query: `inmId == null` AND
// `visibleTo array-contains <uid>`. Anything wider is refused as a whole, so
// the query's shape is pinned here.
import { describe, it, expect, vi, beforeEach } from 'vitest'

const calls = vi.hoisted(() => ({ constraints: [] as unknown[], path: '' }))
const getDocs = vi.hoisted(() => vi.fn())
vi.mock('firebase/firestore', () => ({
  collection: (_db: unknown, path: string) => { calls.path = path; return { path } },
  where: (field: string, op: string, value: unknown) => ({ type: 'where', field, op, value }),
  orderBy: (field: string, dir: string) => ({ type: 'orderBy', field, dir }),
  limit: (n: number) => ({ type: 'limit', n }),
  query: (_c: unknown, ...constraints: unknown[]) => { calls.constraints = constraints; return { constraints } },
  getDocs: (q: unknown) => getDocs(q),
}))
vi.mock('@/lib/firebase', () => ({ db: {} }))

import { ACTIVITY_PAGE_SIZE, fetchMyActivity } from '../activityService'

beforeEach(() => {
  getDocs.mockReset()
  calls.constraints = []
})

describe('fetchMyActivity', () => {
  it('asks only for personal rows the person may read, newest first', async () => {
    getDocs.mockResolvedValue({ docs: [] })
    await fetchMyActivity('uid-1')
    expect(calls.path).toBe('activity')
    expect(calls.constraints).toEqual([
      { type: 'where', field: 'inmId', op: '==', value: null },
      { type: 'where', field: 'visibleTo', op: 'array-contains', value: 'uid-1' },
      { type: 'orderBy', field: 'at', dir: 'desc' },
      { type: 'limit', n: ACTIVITY_PAGE_SIZE },
    ])
  })

  it('turns the rows into events and drops anything that is not a personal row', async () => {
    getDocs.mockResolvedValue({
      docs: [
        { id: 'a', data: () => ({ inmId: null, actor: { kind: 'person', uid: 'uid-1' }, via: 'web', command: 'listing.update', result: 'applied', at: null }) },
        { id: 'b', data: () => ({ inmId: 'inm', actor: { kind: 'person', uid: 'uid-1' }, result: 'applied' }) },
      ],
    })
    const rows = await fetchMyActivity('uid-1')
    expect(rows.map((r) => r.id)).toEqual(['a'])
  })

  it('a refusal by the rules reaches the caller (the page says so)', async () => {
    getDocs.mockRejectedValue(Object.assign(new Error('denied'), { code: 'permission-denied' }))
    await expect(fetchMyActivity('uid-1')).rejects.toMatchObject({ code: 'permission-denied' })
  })

  it('never queries without a person', async () => {
    await expect(fetchMyActivity('')).rejects.toThrow()
    expect(getDocs).not.toHaveBeenCalled()
  })
})
