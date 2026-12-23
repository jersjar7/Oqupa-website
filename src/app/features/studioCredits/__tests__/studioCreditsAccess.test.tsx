// @vitest-environment jsdom
// STU-L2 — the two switches and who may open the credit pages; off, the address leads to /app.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

const h = vi.hoisted(() => ({
  sw: { estudioIA: true, estudioCredits: true } as Record<string, boolean | 'loading'>,
  ctx: { ctx: { kind: 'person' }, settled: true } as { ctx: unknown; settled: boolean },
  uid: 'u1' as string | null,
}))
vi.mock('@/lib/capabilitySwitches', () => ({ useCapabilitySwitchState: (n: string) => h.sw[n] ?? false, useCapabilitySwitch: (n: string) => h.sw[n] === true }))
vi.mock('@/app/features/account/accountContext', async (orig) => ({ ...(await orig<typeof import('@/app/features/account/accountContext')>()), useAccountContext: () => h.ctx }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: (sel: (s: unknown) => unknown) => sel({ firebaseUser: h.uid ? { uid: h.uid } : null }) }))
vi.mock('../pages/ComprarPage', () => ({ default: ({ accountKey }: { accountKey: string }) => <p>COMPRAR {accountKey}</p> }))
vi.mock('../pages/MovimientosPage', () => ({ default: ({ accountKey }: { accountKey: string }) => <p>MOVS {accountKey}</p> }))

import { EstudioComprar, EstudioMovimientos } from '../StudioRoutes'
import { accountKeyFor } from '../studioCreditsAccess'

const at = (path: string) => render(
  <MemoryRouter initialEntries={[path]}>
    <Routes>
      <Route path="/app" element={<p>HOME</p>} />
      <Route path="/app/estudio/comprar" element={<EstudioComprar />} />
      <Route path="/app/estudio/movimientos" element={<EstudioMovimientos />} />
    </Routes>
  </MemoryRouter>,
)

describe('credit pages: switches and account', () => {
  beforeEach(() => { cleanup(); h.sw = { estudioIA: true, estudioCredits: true }; h.ctx = { ctx: { kind: 'person' }, settled: true }; h.uid = 'u1' })

  it('both switches on: a person\'s own account is her uid', async () => {
    at('/app/estudio/comprar')
    expect(await screen.findByText('COMPRAR u1')).toBeTruthy()
  })
  it('an inmobiliaria admin acts as inm_<id>', async () => {
    h.ctx = { ctx: { kind: 'member', inmId: 'X9', inmName: 'Sol', role: 'admin', logoKey: null }, settled: true }
    at('/app/estudio/movimientos')
    expect(await screen.findByText('MOVS inm_X9')).toBeTruthy()
  })
  it('an asesor member is sent away', () => {
    h.ctx = { ctx: { kind: 'member', inmId: 'X9', inmName: 'Sol', role: 'asesor', logoKey: null }, settled: true }
    at('/app/estudio/comprar')
    expect(screen.getByText('HOME')).toBeTruthy()
  })
  it.each([['estudioIA'], ['estudioCredits']])('with %s off the address leads to /app', (name) => {
    h.sw = { estudioIA: true, estudioCredits: true, [name]: false }
    at('/app/estudio/comprar')
    expect(screen.getByText('HOME')).toBeTruthy()
    cleanup()
    at('/app/estudio/movimientos')
    expect(screen.getByText('HOME')).toBeTruthy()
  })
  it('while a switch is still being read nothing is shown and nobody is sent away', () => {
    h.sw = { estudioIA: 'loading', estudioCredits: true }
    at('/app/estudio/comprar')
    expect(screen.queryByText('HOME')).toBeNull()
    expect(screen.queryByText(/COMPRAR/)).toBeNull()
  })
  it('waits for the account context before choosing the account', () => {
    h.ctx = { ctx: null, settled: false }
    at('/app/estudio/comprar')
    expect(screen.queryByText('HOME')).toBeNull()
    expect(screen.queryByText(/COMPRAR/)).toBeNull()
  })
  it('accountKeyFor: no uid, no account', () => {
    expect(accountKeyFor(null, { kind: 'person' }, true)).toBeNull()
    expect(accountKeyFor('u1', { kind: 'independent' }, true)).toBe('u1')
  })
})
