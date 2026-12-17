// PRO-13 — membership.mine's PRO-00 fields, as the website reads them:
//   request.noPlace  the Gratis inmobiliaria has no free place for him yet
//   closed           his last request closed on its day {inmName, closedAt}
// Both exist only while the server's `cedePlace` is on; absent, the answer
// reads exactly as before (noPlace false, closed null). Names are made up.
import { describe, it, expect, vi, beforeEach } from 'vitest'

const callable = vi.fn()
vi.mock('firebase/functions', () => ({
  getFunctions: (_app: unknown, region: string) => ({ region }),
  httpsCallable: () => callable,
}))

import { readMine } from '../membershipService'

const DEC24 = Date.parse('2026-12-24T17:00:00Z')

beforeEach(() => callable.mockReset())

describe('readMine (PRO-00 fields)', () => {
  it('without the new fields: noPlace false and closed null, as before', async () => {
    callable.mockResolvedValue({ data: { status: 'ok', member: null, request: { inmName: 'Tangarará', expiresAt: DEC24 } } })
    const out = await readMine('uMiguel')
    expect(out.ok && out.mine).toEqual({
      member: null,
      request: { inmName: 'Tangarará', expiresAt: DEC24, noPlace: false },
      closed: null,
    })
  })

  it('request.noPlace true is read', async () => {
    callable.mockResolvedValue({ data: { status: 'ok', member: null, request: { inmName: 'Tangarará', expiresAt: DEC24, noPlace: true }, closed: null } })
    const out = await readMine('uMiguel')
    expect(out.ok && out.mine.request?.noPlace).toBe(true)
  })

  it('only a literal true counts as no place', async () => {
    callable.mockResolvedValue({ data: { status: 'ok', member: null, request: { inmName: 'Tangarará', expiresAt: DEC24, noPlace: 'yes' } } })
    const out = await readMine('uMiguel')
    expect(out.ok && out.mine.request?.noPlace).toBe(false)
  })

  it('closed is read with its name and day', async () => {
    callable.mockResolvedValue({ data: { status: 'ok', member: null, request: null, closed: { inmName: 'Tangarará', closedAt: DEC24 } } })
    const out = await readMine('uMiguel')
    expect(out.ok && out.mine.closed).toEqual({ inmName: 'Tangarará', closedAt: DEC24 })
  })

  it('a closed answer without a day is ignored', async () => {
    callable.mockResolvedValue({ data: { status: 'ok', member: null, request: null, closed: { inmName: 'Tangarará' } } })
    const out = await readMine('uMiguel')
    expect(out.ok && out.mine.closed).toBeNull()
  })
})
