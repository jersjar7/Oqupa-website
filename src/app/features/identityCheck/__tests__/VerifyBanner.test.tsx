// @vitest-environment jsdom
// NEG-44b (Z53, Z54) — the strip offering «Verificar la inmobiliaria»: only with the switch on, to the titular,
// while the page is not «Verificada».
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

const h = vi.hoisted(() => ({
  sw: true,
  team: vi.fn(),
  company: vi.fn(),
}))
vi.mock('@/lib/capabilitySwitches', () => ({ useCapabilitySwitch: () => h.sw, useCapabilitySwitchState: () => h.sw }))
vi.mock('@/app/features/inmobiliaria/services/membershipService', () => ({ readTeam: (...a: unknown[]) => h.team(...a) }))
vi.mock('@/app/features/companyPages/services/publicPagesService', () => ({ publicPagesService: { getCompany: (...a: unknown[]) => h.company(...a) } }))

import VerifyBanner from '../VerifyBanner'

const show = () => render(<MemoryRouter><VerifyBanner inmId="inmAaaaa11" /></MemoryRouter>)
beforeEach(() => {
  h.sw = true
  h.team = vi.fn(async () => ({ ok: true, team: { me: { uid: 'u', titular: true } } }))
  h.company = vi.fn(async () => ({ rucVerified: false }))
})
afterEach(cleanup)

describe('VerifyBanner', () => {
  it('shows the drawn strip to the titular and links to the check', async () => {
    show()
    expect(await screen.findByText('Confirma que eres tú para mostrar «Verificada»')).toBeTruthy()
    expect(screen.getByText('Toma 2 minutos. Tu página y tus propiedades siguen visibles mientras tanto.')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Verificar la inmobiliaria' }).getAttribute('href')).toBe('/negocio/verificar')
  })
  it('shows nothing and asks nothing while the switch is off', async () => {
    h.sw = false
    show()
    await new Promise((r) => setTimeout(r, 20))
    expect(screen.queryByTestId('verify-banner')).toBeNull()
    expect(h.team).not.toHaveBeenCalled()
  })
  it('shows nothing to an admin who is not the titular', async () => {
    h.team = vi.fn(async () => ({ ok: true, team: { me: { uid: 'u', titular: false } } }))
    show()
    await waitFor(() => expect(h.team).toHaveBeenCalled())
    await new Promise((r) => setTimeout(r, 20))
    expect(screen.queryByTestId('verify-banner')).toBeNull()
  })
  it('shows nothing once the page is Verificada', async () => {
    h.company = vi.fn(async () => ({ rucVerified: true }))
    show()
    await waitFor(() => expect(h.company).toHaveBeenCalled())
    await new Promise((r) => setTimeout(r, 20))
    expect(screen.queryByTestId('verify-banner')).toBeNull()
  })
  it('shows nothing when the team cannot be read', async () => {
    h.team = vi.fn(async () => ({ ok: false }))
    show()
    await waitFor(() => expect(h.team).toHaveBeenCalled())
    await new Promise((r) => setTimeout(r, 20))
    expect(screen.queryByTestId('verify-banner')).toBeNull()
  })
})
