// @vitest-environment jsdom
// COV-02 — «Tu página y QR» states as drawn, behind `webConceptAlign`:
// Modo vitrina off (concept w-vitset-off F34) — the TV view is a quiet muted
// box saying «Modo vitrina está apagado.», the two settings grey, the TV
// address on one line; and the page not ready yet (w-vitset-notready F35) —
// the shop icon in a soft-green circle, «Tu página aún no está lista» and
// when it appears. Switch off: NEG-22 as built.
import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

vi.mock('../services/tuPaginaService', () => ({ updateProfile: vi.fn(), readPageStats: vi.fn() }))
vi.mock('@/app/features/companyPages/services/publicPagesService', () => ({ publicPagesService: {} }))
vi.mock('@/lib/capabilitySwitches', () => ({ useCapabilitySwitchState: () => true, useCapabilitySwitch: () => true }))
vi.mock('@/app/features/account/accountContext', () => ({
  useAccountContext: () => ({ on: true, ctx: { kind: 'member', inmId: 'inmA', inmName: 'Sol del Norte', role: 'admin' }, settled: true, ready: true }),
}))
vi.mock('qrcode', () => ({ toString: (t: string) => Promise.resolve(`<svg data-t="${t}"></svg>`) }))

import { TuPaginaNotReady, TuPaginaView, VitrinaPreview } from '../pages/TuPaginaPage'

const COMPANY = {
  id: 'inmA', name: 'Sol del Norte', slug: 'sol-del-norte', about: '', logoKey: null, coverKey: null,
  districts: ['PE200101'], whatsapp: null, rucVerified: true, sinceYear: 2026,
  vitrina: { on: false, show: 'todas' as const, seconds: 12 },
}
const FEED = { public: true, slug: 'sol-del-norte', shortCode: 'abc2def', listingIds: ['l1'], listingCount: 42, vitrinaIds: ['l1'], extras: true }

const view = (drawn: boolean) => render(
  <MemoryRouter>
    <TuPaginaView company={COMPANY} feed={FEED} stats={{ qrVisits: 26, pageVisits: 140 }} origin="https://oqupa.com" printOn={false}
      onSaveVitrina={vi.fn()} onCopied={() => {}} drawn={drawn}
      vitrinaPreview={<VitrinaPreview src="/x/vitrina" settings={COMPANY.vitrina} drawn={drawn} />} />
  </MemoryRouter>,
)

describe('Modo vitrina off', () => {
  it('drawn: a muted box, no TV frame; the settings grey; the TV address on one line', () => {
    view(true)
    const preview = screen.getByTestId('vitrina-preview')
    expect(preview.textContent).toBe('Modo vitrina está apagado.')
    expect(preview.className).not.toContain('ring-ink')
    expect(preview.className).toContain('bg-surface-muted')
    expect((screen.getByLabelText('Mostrar') as HTMLSelectElement).disabled).toBe(true)
    expect((screen.getByLabelText('Cambiar cada') as HTMLSelectElement).disabled).toBe(true)
    // Grey, as drawn: the disabled look is explicit, not the browser's.
    expect(screen.getByLabelText('Mostrar').className).toContain('disabled:bg-surface-muted')
    expect(screen.getByRole('option', { name: 'Todas las propiedades disponibles' })).toBeTruthy()
    expect(preview.className).not.toContain('aspect-video')
    const address = screen.getByTestId('vitrina-address')
    expect(address.querySelector('br')).toBeNull()
    expect(address.textContent).toBe('Dirección para el televisor: oqupa.com/inmobiliaria/inmA/vitrina')
  })

  it('switch off: the TV frame and the address under its label, as built', () => {
    view(false)
    expect(screen.getByTestId('vitrina-preview').className).toContain('ring-ink')
    expect(screen.getByTestId('vitrina-address').querySelector('br')).not.toBeNull()
  })
})

describe('Tu página not ready', () => {
  it('drawn: the shop icon, the title without a full stop, when it appears', () => {
    render(<TuPaginaNotReady drawn />)
    expect(screen.getByRole('heading', { name: 'Tu página aún no está lista' })).toBeTruthy()
    expect(screen.getByText('Aparece en cuanto tu inmobiliaria esté activa en Oqupa.')).toBeTruthy()
    expect(screen.getByTestId('notready-icon').className).toContain('bg-green-soft')
  })

  it('switch off: as built', () => {
    render(<TuPaginaNotReady drawn={false} />)
    expect(screen.getByRole('heading', { name: 'Tu página aún no está lista.' })).toBeTruthy()
  })
})
