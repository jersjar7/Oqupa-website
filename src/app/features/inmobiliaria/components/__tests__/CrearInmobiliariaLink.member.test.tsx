// @vitest-environment jsdom
// NEG-13 (ADR-086): one person, one account. A member of an inmobiliaria is
// never offered a second one: no "Crear mi inmobiliaria" while she is a member.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import type { AccountContext } from '@/app/features/account/accountContext'

const st = { ctx: null as AccountContext | null }
vi.mock('@/lib/capabilitySwitches', () => ({
  useCapabilitySwitch: () => true,
  useCapabilitySwitchState: () => true,
}))

const { default: CrearInmobiliariaLink } = await import('../CrearInmobiliariaLink')
const renderLink = () => render(<MemoryRouter><CrearInmobiliariaLink account={st.ctx} /></MemoryRouter>)

beforeEach(() => { st.ctx = null })

describe('CrearInmobiliariaLink and membership', () => {
  it('a member sees nothing', () => {
    st.ctx = { kind: 'member', inmId: 'sol1', inmName: 'Sol del Norte', logoKey: null, role: 'asesor' }
    const { container } = renderLink()
    expect(container.innerHTML).toBe('')
  })
  it('while membership is still being read, it shows as before (the server refuses a member anyway)', () => {
    st.ctx = null
    renderLink()
    expect(screen.getByRole('link', { name: /Crear mi inmobiliaria/ })).toBeTruthy()
  })
  it.each<[string, AccountContext]>([['independent', { kind: 'independent' }], ['person', { kind: 'person' }]])('%s still sees it', (_n, ctx) => {
    st.ctx = ctx
    renderLink()
    expect(screen.getByRole('link', { name: /Crear mi inmobiliaria/ })).toBeTruthy()
  })
})
