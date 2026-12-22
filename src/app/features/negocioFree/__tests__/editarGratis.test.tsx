// @vitest-environment jsdom
// PRO-15 (F61 w-x-editpage-gratis) — Editar página of a Gratis inmobiliaria: the
// cover shows switched off, «La portada es parte de Oqupa Negocio · Ver planes»,
// no way to choose one; logo, name, WhatsApp and «Sobre la inmobiliaria` stay.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

const st = vi.hoisted(() => ({ switches: {} as Record<string, boolean> }))
vi.mock('@/lib/capabilitySwitches', () => ({
  useCapabilitySwitch: (n: string) => st.switches[n] === true,
  useCapabilitySwitchState: (n: string) => st.switches[n] === true,
}))
vi.mock('@/app/features/tuPagina/services/tuPaginaService', () => ({ updateProfile: vi.fn(), uploadPageImage: vi.fn() }))
vi.mock('@/app/features/companyPages/services/publicPagesService', () => ({ publicPagesService: { getListingsByIds: vi.fn().mockResolvedValue([]) } }))
vi.mock('@/app/features/negocioFree/useGratisInm', () => ({ useGratisInm: () => ({ status: 'off' }) }))
vi.mock('@/app/features/account/accountContext', () => ({ useAccountContext: () => ({ ctx: null, settled: true }) }))
vi.mock('@/app/features/inmobiliaria/lib/officialDistricts', () => ({ useDistrictNames: () => ({ names: ['Piura'], region: null }) }))

import { EditarForm } from '@/app/features/tuPagina/pages/EditarPaginaPage'
import { ToastProvider } from '@/app/components/ui/Toast'

const company = { id: 'i', name: 'Tangarará', slug: 'tangarara', about: 'Casas en Piura.', logoKey: null, coverKey: null, districts: ['PE200101'], whatsapp: '51900000233', rucVerified: true, sinceYear: 2019, vitrina: { on: false, show: 'todas', seconds: 12 } } as never
const feed = (extras: boolean) => ({ public: true, slug: 'tangarara', shortCode: 'abc', listingIds: [], listingCount: 6, vitrinaIds: [], extras }) as never
const show = (o: { coverOff?: boolean; extras?: boolean }) => render(
  <MemoryRouter><ToastProvider><EditarForm inmId="i" company={company} feed={feed(o.extras ?? false)} onSaved={() => {}} photos={[]} coverOff={o.coverOff} /></ToastProvider></MemoryRouter>,
)

beforeEach(() => { st.switches = { negocioBilling: true } })
afterEach(cleanup)

describe('Editar página — Gratis', () => {
  it('the cover is shown off with Ver planes, and cannot be chosen', () => {
    show({ coverOff: true })
    expect(screen.getByTestId('cover-off').textContent).toContain('La portada es parte de Oqupa Negocio')
    expect(screen.getByRole('link', { name: 'Ver planes' }).getAttribute('href')).toBe('/planes')
    expect(screen.queryByLabelText('Cambiar portada')).toBeNull()
    expect(screen.queryByRole('button', { name: /cambiar portada/i })).toBeNull()
  })
  it('no buy button here, only the way to the plans; logo, name, WhatsApp and Sobre la inmobiliaria stay', () => {
    show({ coverOff: true })
    expect(screen.queryByRole('link', { name: /activar negocio/i })).toBeNull()
    expect(screen.getByLabelText('Cambiar logo')).toBeTruthy()
    expect(screen.getByLabelText(/Nombre/)).toBeTruthy()
    expect(screen.getByLabelText(/Sobre la inmobiliaria/i)).toBeTruthy()
  })
  it('billing off: the band is said, with no link to a missing page', () => {
    st.switches = {}
    show({ coverOff: true })
    expect(screen.getByTestId('cover-off')).toBeTruthy()
    expect(screen.queryByRole('link', { name: 'Ver planes' })).toBeNull()
  })
  it('as before without the flag: no off band; with Negocio the cover is offered', () => {
    show({ coverOff: false })
    expect(screen.queryByTestId('cover-off')).toBeNull()
    cleanup()
    show({ extras: true })
    expect(screen.getByLabelText('Cambiar portada')).toBeTruthy()
    expect(screen.queryByTestId('cover-off')).toBeNull()
  })
})
