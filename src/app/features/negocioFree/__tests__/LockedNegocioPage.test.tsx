// @vitest-environment jsdom
// PRO-15 (F58 w-locked-gratis) — a Negocio page opened on Gratis: what is free,
// what Negocio adds, the price in dollars with the soles beside it,
// ACTIVAR NEGOCIO and Ver planes. Never «Renovar».
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

const st = vi.hoisted(() => ({ meta: null as null | { title: string; subtitle?: string }, billing: true, rate: 3.75 as number | null }))
vi.mock('@/app/components/shell/pageMetaContext', () => ({ useSetPageMeta: (m: { title: string; subtitle?: string }) => { st.meta = m } }))
vi.mock('@/lib/capabilitySwitches', () => ({
  useCapabilitySwitch: (n: string) => n === 'negocioBilling' && st.billing,
  useCapabilitySwitchState: (n: string) => n === 'negocioBilling' && st.billing,
}))
vi.mock('@/lib/fxRate', async (orig) => ({ ...(await orig<typeof import('@/lib/fxRate')>()), useFxRate: () => (st.rate ? { usdToPen: st.rate, rateDate: '2026-12-22' } : null) }))

import LockedNegocioPage from '../pages/LockedNegocioPage'

beforeEach(() => { st.billing = true; st.rate = 3.75 })
afterEach(cleanup)
const show = (kind: 'analitica' | 'grupos' = 'analitica') => render(<MemoryRouter><LockedNegocioPage kind={kind} inmName="Tangarará" /></MemoryRouter>)

describe('LockedNegocioPage', () => {
  it('Analítica as drawn: title, the inmobiliaria, free side and Negocio side', () => {
    show()
    expect(st.meta).toEqual({ title: 'Analítica', subtitle: 'Tangarará' })
    expect(screen.getByText('Ya lo tienes gratis')).toBeTruthy()
    expect(screen.getByText(/Cada propiedad muestra sus números/)).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Ir a propiedades' }).getAttribute('href')).toBe('/app/listings')
    expect(screen.getByText('Con Oqupa Negocio')).toBeTruthy()
    expect(screen.getByText('El informe semanal y las descargas')).toBeTruthy()
  })
  it('the price is Negocio\'s from the shared list, with the soles beside it', () => {
    show()
    expect(screen.getByText('US$ 9.99 al mes')).toBeTruthy()
    expect(screen.getByText('aprox. S/. 37.50 · con 1 asesor')).toBeTruthy()
    expect(screen.getByText(/US\$ 2\.99 por cada asesor más\. Es el total: no se suma nada al pagar\./)).toBeTruthy()
  })
  it('ACTIVAR NEGOCIO goes to /negocio/activar and Ver planes to /planes; never «Renovar»', () => {
    show()
    expect(screen.getByRole('link', { name: 'Activar Negocio' }).getAttribute('href')).toBe('/negocio/activar')
    expect(screen.getByRole('link', { name: 'Ver planes' }).getAttribute('href')).toBe('/planes')
    expect(document.body.textContent).not.toMatch(/renovar/i)
  })
  it('with no stored rate the soles are left out, not invented', () => {
    st.rate = null
    show()
    expect(screen.getByText('con 1 asesor')).toBeTruthy()
    expect(document.body.textContent).not.toMatch(/S\/\./)
  })
  it('billing off: nothing is sold and no link leads to a missing page', () => {
    st.billing = false
    show()
    expect(screen.queryByRole('link', { name: 'Activar Negocio' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Ver planes' })).toBeNull()
    expect(screen.queryByText(/US\$ 9\.99/)).toBeNull()
    expect(screen.getByText('Ya lo tienes gratis')).toBeTruthy()
  })
  it('Grupos uses the same page with its own words', () => {
    show('grupos')
    expect(st.meta?.title).toBe('Grupos')
    expect(screen.getByText('Juntar propiedades en grupos')).toBeTruthy()
  })
})
