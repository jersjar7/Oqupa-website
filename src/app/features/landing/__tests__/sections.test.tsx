// @vitest-environment jsdom
// LAND-W: the calculator and the chat simulation on the page, and the drawn words.
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

vi.mock('@/components/layout/Header', () => ({
  PublishCta: ({ children, className }: { children: React.ReactNode; className?: string }) => <a className={className} href="/app/login">{children}</a>,
  AuthBlock: () => null,
}))
vi.mock('@/stores/authStore', () => ({ useAuthStore: (sel?: (s: unknown) => unknown) => { const st = { firebaseUser: null, isInitialized: true }; return sel ? sel(st) : st } }))
vi.mock('@/stores/deviceSavesStore', () => ({ useDeviceSavesStore: (sel: (s: unknown) => unknown) => sel({ ids: [] }) }))
vi.mock('@/app/features/entrar/entrarStore', () => ({ useEntrarStore: (sel: (s: unknown) => unknown) => sel({ openEntrar: () => {} }) }))
vi.mock('@/app/features/entrar/webAccount', () => ({ useWebAccount: () => true }))
vi.mock('@/pages/ExplorarPage', () => ({ default: () => <div>mapa</div> }))
vi.mock('@/app/features/mapFirst/webgl', () => ({ webglAvailable: () => true }))

import { PlansSection, AssistantSection, OwnersSection } from '../NewLanding'

afterEach(cleanup)
const wrap = (ui: React.ReactNode) => render(<MemoryRouter>{ui}</MemoryRouter>)

describe('Planes', () => {
  it('shows the product prices with their soles lines', () => {
    wrap(<PlansSection />)
    expect(screen.getAllByText(/US\$ 9\.99/).length).toBeGreaterThan(0)
    expect(screen.getByText(/al mes · aprox\. S\/\. 37\.50/)).toBeTruthy()
    expect(screen.getByText(/por asesor al mes · aprox\. S\/\. 22\.50/)).toBeTruthy()
    expect(screen.getByText(/aprox\. S\/\. 18\.70 · Un solo pago/)).toBeTruthy()
  })
  it('the calculator moves with the steppers, with the drawn soles line', () => {
    wrap(<PlansSection />)
    const total = () => document.getElementById('monthly')!.textContent
    expect(total()).toBe('US$ 9.99')
    for (let i = 0; i < 4; i++) fireEvent.click(screen.getByLabelText('Añadir: Asesores en Negocio'))
    for (let i = 0; i < 5; i++) fireEvent.click(screen.getByLabelText('Añadir: Con Asistente IA'))
    expect(document.getElementById('team-count')!.textContent).toBe('5')
    expect(total()).toBe('US$ 51.90')
    expect(screen.getByText('IGV incluido · aprox. S/. 194.60')).toBeTruthy()
  })
})

describe('Asistente IA chat', () => {
  it('plays to the booked visit and can be reset', () => {
    wrap(<AssistantSection />)
    const next = () => screen.getByRole('button', { name: /→|Visita agendada/ })
    fireEvent.click(next()); fireEvent.click(next()); fireEvent.click(next())
    const log = document.getElementById('chat-log')!
    expect(within(log).getAllByText(/./).length).toBe(4)
    expect(screen.getByText('✓ Visita agendada')).toBeTruthy()
    expect((document.getElementById('chat-next') as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(screen.getByLabelText('Reiniciar conversación'))
    expect(within(log).getAllByText(/./).length).toBe(1)
  })
})

describe('the words', () => {
  it('say asesores, never agentes', () => {
    wrap(<><AssistantSection /><OwnersSection /><PlansSection /></>)
    expect(document.body.textContent).not.toMatch(/agente/i)
    expect(screen.getByText('Publicar gratis')).toBeTruthy()
  })
})
