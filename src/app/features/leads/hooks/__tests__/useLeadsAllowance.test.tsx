// @vitest-environment jsdom
// NEG-34: whose count the page shows — the team's shared one, or the asesor's own.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'

const s = vi.hoisted(() => ({
  on: true as boolean | 'loading',
  ctx: { kind: 'independent' } as unknown, settled: true,
  user: { claimMonth: '', claimsThisMonth: 0 } as unknown,
  usage: null as unknown, throws: false,
}))
vi.mock('@/lib/capabilitySwitches', () => ({ useCapabilitySwitchState: () => s.on }))
vi.mock('@/app/features/account/accountContext', () => ({ useAccountContext: () => ({ ctx: s.ctx, settled: s.settled }) }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: (sel: (x: unknown) => unknown) => sel({ user: s.user }) }))
vi.mock('@/lib/firebase', () => ({ db: {} }))
vi.mock('firebase/firestore', () => ({
  doc: (_d: unknown, ...p: string[]) => p.join('/'),
  getDoc: async () => { if (s.throws) throw new Error('permission-denied'); return { exists: () => s.usage !== null, data: () => s.usage } },
}))

import { useLeadsAllowance } from '../useLeadsAllowance'
import { limaMonth } from '../../lib/leadsAllowance'

const wrap = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{children}</QueryClientProvider>
)

describe('useLeadsAllowance', () => {
  beforeEach(() => {
    s.on = true; s.settled = true; s.usage = null; s.throws = false
    s.ctx = { kind: 'independent' }
    s.user = { claimMonth: limaMonth(), claimsThisMonth: 1 }
  })

  it('is off while the server switch is off, so the page stays as it was', () => {
    s.on = false
    expect(renderHook(() => useLeadsAllowance(), { wrapper: wrap }).result.current).toEqual({ status: 'off' })
  })

  it('an asesor alone has 1 a month, his own count', () => {
    const { result } = renderHook(() => useLeadsAllowance(), { wrapper: wrap })
    const r = result.current
    expect(r.status).toBe('on')
    if (r.status === 'on') {
      expect(r.allowance).toMatchObject({ scope: 'asesor', limit: 1, used: 1, atLimit: true, needMore: false, who: expect.stringMatching(/^Tú · /) })
    }
  })

  it('last month\'s count is no count', () => {
    s.user = { claimMonth: '2020-01', claimsThisMonth: 1 }
    const r = renderHook(() => useLeadsAllowance(), { wrapper: wrap }).result.current
    expect(r.status === 'on' && r.allowance.used).toBe(0)
  })

  it('a member of a team shows the team\'s shared count and 5 places plus the extras it was given', async () => {
    s.ctx = { kind: 'member', inmId: 'sol1', inmName: 'Sol del Norte', role: 'asesor' }
    s.usage = { used: 3, extra: 2 }
    const { result } = renderHook(() => useLeadsAllowance(), { wrapper: wrap })
    await waitFor(() => expect(result.current.status).toBe('on'))
    const r = result.current
    expect(r.status === 'on' && r.allowance).toMatchObject({ scope: 'team', used: 3, limit: 7, atLimit: false })
  })

  it('a team month not written yet is 0 of 5', async () => {
    s.ctx = { kind: 'member', inmId: 'sol1', inmName: 'Sol del Norte', role: 'asesor' }
    const { result } = renderHook(() => useLeadsAllowance(), { wrapper: wrap })
    await waitFor(() => expect(result.current.status).toBe('on'))
    const r = result.current
    expect(r.status === 'on' && r.allowance).toMatchObject({ used: 0, limit: 5, atLimit: false })
  })

  it('a failed read shows no number and blocks nothing', async () => {
    s.ctx = { kind: 'member', inmId: 'sol1', inmName: 'Sol del Norte', role: 'admin' }
    s.throws = true
    const { result } = renderHook(() => useLeadsAllowance(), { wrapper: wrap })
    await waitFor(() => expect(result.current.status).toBe('on'))
    const r = result.current
    expect(r.status === 'on' && r.allowance).toMatchObject({ used: null, atLimit: false })
  })
})
