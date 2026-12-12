// @vitest-environment jsdom
// The topbar title follows the page you are on, not the page the dashboard
// first opened on (bug found in the LEAD-05 staging proof, 2026-12-12):
// coming back from Google read "Oqupa" on Mi perfil, and opening Pagos from
// the sidebar still read "Mi perfil".
import { describe, it, expect, vi } from 'vitest'
import { render, screen, act } from '@testing-library/react'
import { createMemoryRouter, RouterProvider, Outlet } from 'react-router-dom'

vi.mock('@/lib/firebase', () => ({ db: {} }))
vi.mock('firebase/firestore', () => ({
  doc: vi.fn(),
  getDoc: vi.fn(() => Promise.reject(new Error('offline'))),
}))
vi.mock('@/stores/authStore', () => ({ useAuthStore: () => ({ user: { id: 'u1', name: 'Ana' } }) }))
vi.mock('@/services/authService', () => ({ authService: { logout: vi.fn() } }))
vi.mock('@/app/components/VerificationBanner', () => ({ default: () => null }))
vi.mock('../Sidebar', () => ({ default: () => null }))
vi.mock('../BottomTabs', () => ({ default: () => null }))
vi.mock('../Topbar', () => ({
  default: ({ title, subtitle }: { title: string; subtitle?: string }) => (
    <header>
      <h1>{title}</h1>
      {subtitle && <p data-testid="subtitle">{subtitle}</p>}
    </header>
  ),
}))

import DashboardShell from '../DashboardShell'
import { useSetPageMeta } from '../pageMetaContext'

function Plain() {
  return <Outlet />
}
function Greeting() {
  useSetPageMeta({ title: 'Hola, Ana', subtitle: 'Tu resumen' })
  return null
}
/** One component kept mounted across two addresses, as a route with a param. */
function Lead({ id }: { id: string }) {
  useSetPageMeta({ title: `Oportunidad ${id}` })
  return null
}
function SameLead() {
  useSetPageMeta({ title: 'Oportunidad' })
  return null
}

function setup(start: string) {
  const router = createMemoryRouter(
    [
      {
        path: '/app',
        element: <DashboardShell />,
        children: [
          { index: true, element: <Greeting /> },
          { path: 'profile', element: <Plain /> },
          { path: 'payments', element: <Plain /> },
          { path: 'calendario', element: <Plain /> },
          { path: 'leads/a', element: <Lead id="a" /> },
          { path: 'x/:id', element: <SameLead /> },
        ],
      },
    ],
    { initialEntries: [start] },
  )
  render(<RouterProvider router={router} />)
  return (to: string) => act(() => { void router.navigate(to) })
}

const title = () => screen.getByRole('heading', { level: 1 }).textContent

describe('DashboardShell — the title follows the page', () => {
  it('coming back from Google (/app/calendario → Mi perfil) reads "Mi perfil"', async () => {
    const go = setup('/app/calendario')
    expect(title()).toBe('Oqupa')
    await go('/app/profile#calendario')
    expect(title()).toBe('Mi perfil')
  })

  it('opening Pagos from Mi perfil reads "Pagos", with its subtitle', async () => {
    const go = setup('/app/profile')
    expect(title()).toBe('Mi perfil')
    await go('/app/payments')
    expect(title()).toBe('Pagos')
    expect(screen.getByTestId('subtitle').textContent).toBe('Historial de compras y reembolsos.')
  })

  it("a page's own title does not stick to the next page", async () => {
    const go = setup('/app')
    expect(title()).toBe('Hola, Ana')
    await go('/app/payments')
    expect(title()).toBe('Pagos')
  })

  it("a page's own title wins over the default, after navigating to it", async () => {
    const go = setup('/app/profile')
    await go('/app/leads/a')
    expect(title()).toBe('Oportunidad a')
    await go('/app')
    expect(title()).toBe('Hola, Ana')
  })

  it('a page kept mounted across two addresses keeps its own title', async () => {
    const go = setup('/app/x/1')
    expect(title()).toBe('Oportunidad')
    await go('/app/x/2')
    expect(title()).toBe('Oportunidad')
  })

  it('a hash change on the same page keeps the title', async () => {
    const go = setup('/app')
    await go('/app#algo')
    expect(title()).toBe('Hola, Ana')
  })
})
