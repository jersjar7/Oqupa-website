// @vitest-environment jsdom
// DISC-10 — the footer (every public page) and Ayuda link the Libro de
// Reclamaciones once its switch is on, and hide it while it is off.
import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

const state = vi.hoisted(() => ({ on: true }))
vi.mock('@/components/AppStoreBadges', () => ({ default: () => null }))
vi.mock('@/lib/cookieSettings', () => ({ openCookieSettings: () => undefined }))
vi.mock('@/lib/capabilitySwitches', () => ({ useCapabilitySwitch: (n: string) => n === 'libroReclamaciones' && state.on }))

import Footer from '../Footer'
import HelpOptions from '@/app/features/help/HelpOptions'

describe('Libro de Reclamaciones links', () => {
  it('the footer links it', () => {
    state.on = true
    render(<MemoryRouter><Footer /></MemoryRouter>)
    expect(screen.getByRole('link', { name: 'Libro de Reclamaciones' }).getAttribute('href')).toBe('/libro-de-reclamaciones')
  })
  it('Ayuda links it', () => {
    state.on = true
    render(<MemoryRouter><HelpOptions /></MemoryRouter>)
    expect(screen.getByRole('link', { name: 'Libro de Reclamaciones' }).getAttribute('href')).toBe('/libro-de-reclamaciones')
  })
  it('neither shows it while the switch is off', () => {
    state.on = false
    render(<MemoryRouter><Footer /><HelpOptions /></MemoryRouter>)
    expect(screen.queryByRole('link', { name: 'Libro de Reclamaciones' })).toBeNull()
  })
})
