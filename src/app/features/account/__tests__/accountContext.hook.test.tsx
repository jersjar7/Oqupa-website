// @vitest-environment jsdom
// NEG-13 review r1: the account is read fresh on every page change (she may
// have just created or joined an inmobiliaria, or been removed), and a failed
// read never shows her as independent.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, act, fireEvent } from '@testing-library/react'
import { MemoryRouter, Link, Routes, Route } from 'react-router-dom'

const st = vi.hoisted(() => ({ lock: null as string | null, fail: false, reads: 0 }))
vi.mock('@/lib/capabilitySwitches', () => ({ useCapabilitySwitch: () => true }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: () => ({ firebaseUser: { uid: 'u1' }, user: { isVerifiedRealtor: true } }) }))
vi.mock('@/lib/firebase', () => ({ db: {} }))
vi.mock('firebase/firestore', () => ({
  doc: (_db: unknown, ...path: string[]) => path.join('/'),
  getDoc: async (path: string) => {
    if (path.startsWith('personMemberships/')) st.reads++
    if (st.fail) throw new Error('permission-denied')
    const snap = (d: Record<string, unknown> | null) => ({ exists: () => d !== null, data: () => d })
    if (path === 'personMemberships/u1') return snap(st.lock ? { activeInmId: st.lock } : null)
    if (path === `memberships/${st.lock}_u1`) return snap({ inmId: st.lock, uid: 'u1', state: 'active', role: 'admin' })
    return snap({ name: 'Sol del Norte', status: 'active' })
  },
}))

const { useAccountContext } = await import('../accountContext')

function Probe() {
  const { ctx } = useAccountContext()
  return <><span data-testid="ctx">{ctx ? ctx.kind : 'none'}</span><Link to="/b">b</Link></>
}
const renderProbe = () => render(
  <MemoryRouter initialEntries={['/a']}><Routes><Route path="*" element={<Probe />} /></Routes></MemoryRouter>,
)
const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)) })

beforeEach(() => { st.lock = null; st.fail = false; st.reads = 0 })

describe('useAccountContext', () => {
  it('reads again on the next page: just created her inmobiliaria → member', async () => {
    renderProbe()
    await flush()
    expect(screen.getByTestId('ctx').textContent).toBe('independent')
    st.lock = 'sol1'
    fireEvent.click(screen.getByText('b'))
    await flush()
    expect(screen.getByTestId('ctx').textContent).toBe('member')
    expect(st.reads).toBe(2)
  })
  it('removed mid-session: back to herself on the next page', async () => {
    st.lock = 'sol1'
    renderProbe()
    await flush()
    expect(screen.getByTestId('ctx').textContent).toBe('member')
    st.lock = null
    fireEvent.click(screen.getByText('b'))
    await flush()
    expect(screen.getByTestId('ctx').textContent).toBe('independent')
  })
  it('a failed read shows nothing new (never "independent")', async () => {
    st.fail = true
    renderProbe()
    await flush()
    expect(screen.getByTestId('ctx').textContent).toBe('none')
  })
})
