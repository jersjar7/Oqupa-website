// @vitest-environment jsdom
// PRO-15 — who is a Gratis inmobiliaria's administradora (switch on, member and
// admin in her own view, plan read as gratis). Everything else: off; a failed
// read: off (the screens stay as they were).
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'

const st = vi.hoisted(() => ({
  on: true as boolean | 'loading',
  ctx: { kind: 'member', inmId: 'inm1', inmName: 'Tangarará', role: 'admin' } as unknown,
  settled: true,
  viewAs: 'self',
  plan: 'gratis' as string | null,
}))
vi.mock('@/lib/capabilitySwitches', () => ({ useCapabilitySwitchState: () => st.on }))
vi.mock('@/app/features/account/accountContext', () => ({ useAccountContext: () => ({ ctx: st.ctx, settled: st.settled }) }))
vi.mock('@/app/components/shell/viewAsContext', () => ({ useViewAsOrSelf: () => st.viewAs }))
vi.mock('@/app/features/negocio/useNegocioPlan', () => ({ readPlanShared: () => Promise.resolve(st.plan) }))

import { useGratisInm } from '../useGratisInm'

beforeEach(() => { st.on = true; st.ctx = { kind: 'member', inmId: 'inm1', inmName: 'Tangarará', role: 'admin' }; st.settled = true; st.viewAs = 'self'; st.plan = 'gratis' })

describe('useGratisInm', () => {
  it('on for an administradora whose plan is gratis', async () => {
    const { result } = renderHook(() => useGratisInm())
    expect(result.current.status).toBe('checking')
    await waitFor(() => expect(result.current).toEqual({ status: 'on', inmId: 'inm1', inmName: 'Tangarará' }))
  })
  it('off with Negocio, paused, or an unreadable plan', async () => {
    for (const plan of ['negocio', 'paused', null]) {
      st.plan = plan
      const { result } = renderHook(() => useGratisInm())
      await waitFor(() => expect(result.current.status).toBe('off'))
    }
  })
  it('off while the switch is off, for an asesor member, for an independent person, and in view-as', () => {
    st.on = false
    expect(renderHook(() => useGratisInm()).result.current.status).toBe('off')
    st.on = true; st.ctx = { kind: 'member', inmId: 'inm1', inmName: 'T', role: 'asesor' }
    expect(renderHook(() => useGratisInm()).result.current.status).toBe('off')
    st.ctx = { kind: 'independent' }
    expect(renderHook(() => useGratisInm()).result.current.status).toBe('off')
    st.ctx = { kind: 'member', inmId: 'inm1', inmName: 'T', role: 'admin' }; st.viewAs = 'asesor'
    expect(renderHook(() => useGratisInm()).result.current.status).toBe('off')
  })
  it('loading while the switch or the account is still being read', () => {
    st.on = 'loading'
    expect(renderHook(() => useGratisInm()).result.current.status).toBe('loading')
    st.on = true; st.settled = false
    expect(renderHook(() => useGratisInm()).result.current.status).toBe('loading')
  })
})
