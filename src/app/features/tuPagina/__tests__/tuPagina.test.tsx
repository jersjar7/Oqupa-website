// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom'

/**
 * NEG-22 — «Tu página y QR» (concept F27) and «Editar página» (F28).
 * Gate: edit the page with its live preview; the QR visits this month; the
 * followers line waits for ACC-09 (not shown).
 */

const svc = vi.hoisted(() => ({ updateProfile: vi.fn(), uploadPageImage: vi.fn(), readPageStats: vi.fn(), recordPageVisit: vi.fn() }))
const pages = vi.hoisted(() => ({ getListingsByIds: vi.fn() }))
vi.mock('../services/tuPaginaService', () => svc)
vi.mock('@/app/features/companyPages/services/publicPagesService', () => ({ publicPagesService: pages }))
vi.mock('@/lib/capabilitySwitches', () => ({ useCapabilitySwitchState: () => true, useCapabilitySwitch: () => true }))
vi.mock('@/app/features/account/accountContext', () => ({
  useAccountContext: () => ({ on: true, ctx: { kind: 'member', inmId: 'inmA', inmName: 'Sol del Norte', role: 'admin' }, settled: true, ready: true }),
}))
vi.mock('qrcode', () => ({ toString: (t: string) => Promise.resolve(`<svg data-t="${t}"></svg>`) }))

import { TuPaginaView } from '../pages/TuPaginaPage'
import { EditarForm } from '../pages/EditarPaginaPage'
import { ToastProvider } from '@/app/components/ui/Toast'
import { aboutError, arrivedFromQr, limaMonth, nameError, whatsappError, whatsappNine } from '../lib/tuPagina'

const COMPANY = {
  id: 'inmA', name: 'Sol del Norte', slug: 'sol-del-norte', about: 'Desde 2014.', logoKey: null, coverKey: null,
  districts: ['PE200101'], whatsapp: '51900000104', rucVerified: true, sinceYear: 2026,
  vitrina: { on: true, show: 'todas' as const, seconds: 12 },
}
const FEED = { public: true, slug: 'sol-del-norte', shortCode: 'abc2def', listingIds: ['l1'], listingCount: 42, vitrinaIds: ['l1'], extras: true }
const ORIGIN = 'https://oqupa.com'

function view(over: Partial<Parameters<typeof TuPaginaView>[0]> = {}) {
  const onSaveVitrina = vi.fn().mockResolvedValue(undefined)
  render(
    <MemoryRouter>
      <TuPaginaView company={COMPANY} feed={FEED} stats={{ qrVisits: 26, pageVisits: 140 }} origin={ORIGIN} printOn={false}
        onSaveVitrina={onSaveVitrina} onCopied={() => {}} vitrinaPreview={<div data-testid="preview" />} {...over} />
    </MemoryRouter>,
  )
  return { onSaveVitrina }
}

beforeEach(() => {
  vi.clearAllMocks()
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) { this.setAttribute('open', '') }
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) { this.removeAttribute('open') }
})

describe('Tu página y QR', () => {
  it('the link and the QR, «Tu QR no cambia», and this month’s visits; no followers line (ACC-09)', async () => {
    view()
    const qr = await screen.findByRole('img', { name: 'Código QR de la página de Sol del Norte' })
    expect(qr.getAttribute('data-qr-text')).toBe('https://oqupa.com/i/abc2def?qr=1')
    expect(screen.getByText('oqupa.com/sol-del-norte')).toBeTruthy()
    expect(screen.getByText('Tu QR no cambia.')).toBeTruthy()
    expect(within(screen.getByTestId('visitas-qr')).getByText('26')).toBeTruthy()
    expect(within(screen.getByTestId('visitas-qr')).getByText('visitas a tu página desde el QR este mes')).toBeTruthy()
    expect(within(screen.getByTestId('visitas-pagina')).getByText('140')).toBeTruthy()
    expect(screen.queryByText(/seguir/i)).toBeNull()
  })
  it('«Imprimir QR» only while its switch is on (NEG-23)', () => {
    view()
    expect(screen.queryByRole('button', { name: /Imprimir QR/i })).toBeNull()
  })
  it('«Imprimir QR» opens the print window when on', async () => {
    view({ printOn: true })
    fireEvent.click(screen.getByRole('button', { name: /Imprimir QR/i }))
    expect(await screen.findByTestId('imprimir-qr')).toBeTruthy()
  })
  it('the TV settings save as they change; the TV address is the page’s vitrina', async () => {
    const { onSaveVitrina } = view()
    fireEvent.change(screen.getByLabelText('Mostrar'), { target: { value: 'alquiler' } })
    expect(onSaveVitrina).toHaveBeenCalledWith({ show: 'alquiler' })
    fireEvent.change(screen.getByLabelText('Cambiar cada'), { target: { value: '20' } })
    expect(onSaveVitrina).toHaveBeenCalledWith({ seconds: 20 })
    fireEvent.click(screen.getByRole('switch', { name: 'Modo vitrina' }))
    await waitFor(() => expect(onSaveVitrina).toHaveBeenCalledWith({ on: false }))
    expect(screen.getByText('oqupa.com/inmobiliaria/inmA/vitrina')).toBeTruthy()
  })
  it('without Oqupa Negocio there are no TV settings', () => {
    view({ feed: { ...FEED, extras: false } })
    expect(screen.queryByLabelText('Mostrar')).toBeNull()
    expect(screen.getByText(/Viene con Oqupa Negocio/)).toBeTruthy()
  })
  it('numbers it could not read show a dash, not a zero', () => {
    view({ stats: null })
    expect(screen.getAllByText('—')).toHaveLength(2)
  })
})

function Where() {
  const l = useLocation()
  return <div data-testid="where" data-path={l.pathname} />
}

function editar(over: { extras?: boolean } = {}) {
  const onSaved = vi.fn()
  render(
    <MemoryRouter initialEntries={['/app/pagina/editar']}>
      <ToastProvider>
        <Routes>
          <Route path="/app/pagina/editar" element={<EditarForm inmId="inmA" company={COMPANY} feed={{ ...FEED, extras: over.extras ?? true }} onSaved={onSaved} photos={[]} />} />
          <Route path="/app/pagina" element={<Where />} />
        </Routes>
      </ToastProvider>
    </MemoryRouter>,
  )
  return { onSaved }
}

describe('Editar página', () => {
  it('the gate: «Así te verán» changes as she types', () => {
    editar()
    const preview = screen.getByTestId('editar-preview')
    expect(within(preview).getByText('Sol del Norte')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: 'Sol del Norte Piura' } })
    expect(within(preview).getByText('Sol del Norte Piura')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Sobre la inmobiliaria'), { target: { value: 'Casas en Castilla.' } })
    expect(within(preview).getByText('Casas en Castilla.')).toBeTruthy()
  })
  it('GUARDAR sends only what changed, then goes back to Tu página y QR', async () => {
    svc.updateProfile.mockResolvedValue({ ok: true, changed: ['name'] })
    const { onSaved } = editar()
    fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: '  Sol   del Norte Piura ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }))
    await waitFor(() => expect(svc.updateProfile).toHaveBeenCalledWith('inmA', { name: 'Sol del Norte Piura' }))
    expect(onSaved).toHaveBeenCalledWith(expect.objectContaining({ name: 'Sol del Norte Piura' }))
    expect((await screen.findByTestId('where')).dataset.path).toBe('/app/pagina')
  })
  it('a wrong field is said and nothing is sent', async () => {
    editar()
    fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: 'S' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }))
    expect(await screen.findByText('Escribe el nombre de la inmobiliaria.')).toBeTruthy()
    expect(svc.updateProfile).not.toHaveBeenCalled()
  })
  it('a refusal stays on the page and says so in Spanish', async () => {
    svc.updateProfile.mockResolvedValue({ ok: false, code: 'forbidden' })
    editar()
    fireEvent.change(screen.getByLabelText('Sobre la inmobiliaria'), { target: { value: 'Otra cosa' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }))
    expect(await screen.findByText('Solo una administradora puede cambiar la página.')).toBeTruthy()
    expect(screen.queryByTestId('where')).toBeNull()
  })
  it('the cover is offered only with Oqupa Negocio', () => {
    editar({ extras: false })
    expect(screen.queryByText('Cambiar portada')).toBeNull()
    expect(screen.getByText('Cambiar logo')).toBeTruthy()
  })
})

describe('the small rules', () => {
  it('a QR arrival is the short link’s own tags, nothing else', () => {
    expect(arrivedFromQr('?utm_source=share&utm_medium=qr&utm_content=pagina_qr')).toBe(true)
    expect(arrivedFromQr('?utm_medium=qr&utm_content=vitrina')).toBe(false)
    expect(arrivedFromQr('')).toBe(false)
  })
  it('the month is Lima’s', () => {
    expect(limaMonth(Date.parse('2027-01-01T03:00:00Z'))).toBe('2026-12')
    expect(limaMonth(Date.parse('2027-01-01T06:00:00Z'))).toBe('2027-01')
  })
  it('checks, in Spanish', () => {
    expect(nameError(' S ')).toBe('Escribe el nombre de la inmobiliaria.')
    expect(nameError('x'.repeat(81))).toBe('Usa 80 caracteres como máximo.')
    expect(aboutError('x'.repeat(601))).toBe('Usa 600 caracteres como máximo.')
    expect(whatsappError('')).toBeNull()
    expect(whatsappError('812345678')).toBe('Un celular empieza con 9.')
    expect(whatsappNine('51987654321')).toBe('987654321')
  })
})
