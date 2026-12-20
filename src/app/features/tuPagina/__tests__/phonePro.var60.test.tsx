// @vitest-environment jsdom
// VAR-60 (m-w-vitset) — «Tu página y QR» on a phone: the QR card (the address,
// «Tu QR no cambia.», IMPRIMIR QR, COPIAR ENLACE) and under it the list of rows
// — Ver mi página, Editar página (Logo, portada, descripción), Distritos donde
// trabajan — instead of the two buttons above it. Modo vitrina stays below.
import { describe, it, expect, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

vi.mock('../services/tuPaginaService', () => ({ updateProfile: vi.fn(), readPageStats: vi.fn() }))
vi.mock('@/app/features/companyPages/services/publicPagesService', () => ({ publicPagesService: {} }))
vi.mock('@/lib/capabilitySwitches', () => ({ useCapabilitySwitchState: () => true, useCapabilitySwitch: () => false }))
vi.mock('@/app/features/account/accountContext', () => ({
  useAccountContext: () => ({ on: true, ctx: { kind: 'member', inmId: 'inmA', inmName: 'Sol del Norte', role: 'admin' }, settled: true, ready: true }),
}))
vi.mock('qrcode', () => ({ toString: (t: string) => Promise.resolve(`<svg data-t="${t}"></svg>`) }))

import { TuPaginaView, VitrinaPreview } from '../pages/TuPaginaPage'

const COMPANY = {
  id: 'inmA', name: 'Sol del Norte', slug: 'sol-del-norte', about: '', logoKey: null, coverKey: null,
  districts: ['PE200101', 'PE200104'], whatsapp: null, rucVerified: true, sinceYear: 2026,
  vitrina: { on: true, show: 'todas' as const, seconds: 12 },
}
const FEED = { public: true, slug: 'sol-del-norte', shortCode: 'abc2def', listingIds: ['l1'], listingCount: 42, vitrinaIds: ['l1'], extras: true }
const view = (phone: boolean) => render(
  <MemoryRouter>
    <TuPaginaView company={COMPANY} feed={FEED} stats={{ qrVisits: 26, pageVisits: 140 }} origin="https://oqupa.com" printOn
      onSaveVitrina={vi.fn()} onCopied={() => {}} phone={phone}
      vitrinaPreview={<VitrinaPreview src="/x/vitrina" settings={COMPANY.vitrina} />} />
  </MemoryRouter>,
)

describe('Tu página y QR on a phone', () => {
  it('the QR card carries the two actions', () => {
    view(true)
    const qr = screen.getByTestId('tu-pagina-qr')
    expect(within(qr).getByText('Tu QR no cambia.')).toBeTruthy()
    expect(within(qr).getByRole('button', { name: /Imprimir QR/ })).toBeTruthy()
    expect(within(qr).getByRole('button', { name: /Copiar enlace/ })).toBeTruthy()
  })
  it('the rows: Ver mi página, Editar página with its line, the districts', () => {
    view(true)
    const rows = screen.getByRole('list', { name: 'Tu página' })
    const items = within(rows).getAllByRole('listitem')
    expect(items[0]!.textContent).toBe('Ver mi página')
    expect(within(items[0]!).getByRole('link').getAttribute('href')).toBe('/sol-del-norte')
    expect(items[1]!.textContent).toBe('Editar páginaLogo, portada, descripción')
    expect(within(items[1]!).getByRole('link').getAttribute('href')).toBe('/app/pagina/editar')
    expect(items[2]!.textContent).toContain('Distritos donde trabajan')
    expect(within(items[2]!).getByRole('link').getAttribute('href')).toBe('/app/pagina/editar')
  })
  it('the two buttons above the QR are gone, Modo vitrina stays', () => {
    view(true)
    expect(screen.getAllByRole('link', { name: /Ver mi página/ })).toHaveLength(1)
    expect(screen.getByTestId('tu-pagina-vitrina')).toBeTruthy()
  })
  it('not a phone: the two buttons, no list', () => {
    view(false)
    expect(screen.queryByRole('list', { name: 'Tu página' })).toBeNull()
    expect(screen.getAllByRole('link', { name: /Editar página/ })).toHaveLength(1)
  })
})
