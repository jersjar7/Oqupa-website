// @vitest-environment jsdom
// LAND-STYLE: on the phone landing the cookie card is a short strip, so the hero's title and VER EL MAPA stay in view.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

const state = vi.hoisted(() => ({ desktop: false }))
vi.mock('@/lib/capabilitySwitches', () => ({ useCapabilitySwitch: (n: string) => n === 'newLanding', useCapabilitySwitchState: () => false }))
vi.mock('@/hooks/useMediaQuery', () => ({ useIsDesktop: () => state.desktop }))
const { default: CookieBanner } = await import('../CookieBanner')

beforeEach(() => { localStorage.clear(); state.desktop = false })

describe('CookieBanner on the phone landing', () => {
  it('is the short strip with both choices, and no long paragraph', () => {
    render(<MemoryRouter initialEntries={['/']}><CookieBanner /></MemoryRouter>)
    expect(screen.getByRole('button', { name: 'ACEPTAR' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'RECHAZAR' })).toBeTruthy()
    expect(screen.queryByText(/Las necesarias para que el sitio funcione/)).toBeNull()
  })
  it('stays the full card on a computer', () => {
    state.desktop = true
    render(<MemoryRouter initialEntries={['/']}><CookieBanner /></MemoryRouter>)
    expect(screen.getByText(/Las necesarias para que el sitio funcione/)).toBeTruthy()
  })
  it('stays the full card on other pages', () => {
    render(<MemoryRouter initialEntries={['/explorar']}><CookieBanner /></MemoryRouter>)
    expect(screen.getByText(/Las necesarias para que el sitio funcione/)).toBeTruthy()
  })
})
