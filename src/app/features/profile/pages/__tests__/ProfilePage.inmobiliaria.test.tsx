// @vitest-environment jsdom
// ACC-03 — Mi perfil carries the way to "Crear mi inmobiliaria" only while the
// commandGateway, inmobiliarias and inmobiliariaCreate switches are all on.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

const state = vi.hoisted(() => ({ switches: {} as Record<string, boolean> }))
vi.mock('@/lib/capabilitySwitches', () => ({
  useCapabilitySwitch: (name: string) => state.switches[name] === true,
  useCapabilitySwitchState: (name: string) => state.switches[name] === true,
}))
vi.mock('@/stores/authStore', () => ({
  useAuthStore: () => ({
    user: {
      id: 'u1', name: 'Ana Prueba', email: 'ana@example.com', isPhoneVerified: true, isIdentityVerified: false,
      isVerifiedRealtor: false, realtorApplicationStatus: null, createdAt: new Date('2026-01-01'),
      contactInfo: null,
    },
    refreshUser: vi.fn(async () => {}),
  }),
}))
vi.mock('@/services/authService', () => ({ authService: { logout: vi.fn(), cleanupRecaptcha: vi.fn() } }))
vi.mock('@/app/components/shell/pageMetaContext', () => ({ useSetPageMeta: () => {} }))
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }))

import ProfilePage from '../ProfilePage'

const renderPage = () => render(<MemoryRouter><ProfilePage /></MemoryRouter>)

beforeEach(() => {
  state.switches = { commandGateway: true, inmobiliarias: true, inmobiliariaCreate: true }
})

describe('ProfilePage — Crear mi inmobiliaria (ACC-03)', () => {
  it('switches on: the link is there', () => {
    renderPage()
    expect(screen.getByRole('link', { name: /Crear mi inmobiliaria/ }).getAttribute('href')).toBe('/app/inmobiliaria/crear')
  })

  it('a switch off: no link', () => {
    state.switches.inmobiliariaCreate = false
    renderPage()
    expect(screen.queryByRole('link', { name: /Crear mi inmobiliaria/ })).toBeNull()
  })
})
