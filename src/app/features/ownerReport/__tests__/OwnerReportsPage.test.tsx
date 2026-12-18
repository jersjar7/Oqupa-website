// @vitest-environment jsdom
// NEG-05, the sender's half — "Informe para el dueño" (concept board G16
// w-an-ownerreport): a new report for one listing (who it is for, what it
// includes), sent from the person's own WhatsApp or copied as a link; and
// "Tus informes", each with when it was made, whether it was opened, and a
// switch. Behind the `ownerReports` server switch (off on production).
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import type { SentReport } from '../sender'

const state = vi.hoisted(() => ({
  switchState: true as boolean | 'loading',
  meta: null as unknown,
  listings: { data: undefined as unknown, isLoading: false },
  reports: { data: undefined as unknown, isLoading: false, error: null as unknown, refetch: vi.fn(() => Promise.resolve()) },
}))
vi.mock('@/lib/capabilitySwitches', () => ({ useCapabilitySwitchState: () => state.switchState }))
vi.mock('@/app/components/shell/pageMetaContext', () => ({ useSetPageMeta: (m: unknown) => { state.meta = m } }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: (sel: (s: unknown) => unknown) => sel({ firebaseUser: { uid: 'me' } }) }))
vi.mock('@/hooks/useListings', () => ({ useUserListingsWithProperties: () => state.listings }))
vi.mock('../useMyOwnerReports', () => ({ useMyOwnerReports: () => state.reports }))
const svc = vi.hoisted(() => ({ create: vi.fn(), setEnabled: vi.fn(), keys: 0 }))
vi.mock('../senderService', () => ({
  createOwnerReport: (...a: unknown[]) => svc.create(...a),
  setOwnerReportEnabled: (...a: unknown[]) => svc.setEnabled(...a),
  newIdempotencyKey: () => `key-00000000000000${++svc.keys}`,
}))
const kit = vi.hoisted(() => ({ copy: vi.fn((_t: string) => Promise.resolve(true)), open: vi.fn((_u: string) => true) }))
vi.mock('@/app/features/share/shareKit', () => ({
  copyText: (t: string) => kit.copy(t),
  openTab: (u: string) => kit.open(u),
  whatsAppShareUrl: (t: string) => `https://wa.me/?text=${encodeURIComponent(t)}`,
}))
vi.mock('@/lib/imageUrl', () => ({ thumbnail: (k: string) => `https://img/${k}` }))
// REP-01: the PDF window is tested on its own (ReportPdfDialog.test.tsx).
vi.mock('../ReportPdfDialog', () => ({
  default: ({ reportId, title, ownerName, initialPeriod }: { reportId: string; title: string; ownerName: string | null; initialPeriod: number }) => (
    <div data-testid="pdf-dialog">{`${reportId}|${title}|${ownerName}|${initialPeriod}`}</div>
  ),
}))

import OwnerReportsPage from '../OwnerReportsPage'

const listing = (id: string, type: string, distrito: string, amount: number, status = 'active') => ({
  listing: { id, status, price: { amount, currency: 'USD' }, media: { photoKeys: [`${id}.webp`], propertyPhotoUrls: [] } },
  property: { propertyType: type, operationType: 'venta', location: { distrito } },
})
const DAY = 86400000
const report = (over: Partial<SentReport> = {}): SentReport => ({
  id: 'R1',
  listingId: 'L1',
  ownerName: 'Carlos Ruiz',
  enabled: true,
  disabledAt: null,
  availableUntil: new Date(Date.now() + 60 * DAY),
  opens: 0,
  lastOpenedAt: null,
  createdAt: new Date(Date.now() - 3 * DAY),
  senderKey: 'SK1',
  version: 1,
  include: { numbers: true, daily: true, searches: true, pricePerM2: true, places: false },
  period: 30,
  ...over,
})

const renderPage = (path = '/app/analitica/informes') =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/app/analitica/informes" element={<OwnerReportsPage />} />
        <Route path="/app/analitica" element={<div>ANALITICA</div>} />
      </Routes>
    </MemoryRouter>,
  )

// jsdom has no window.open: every test gets a null window (the after-the-reply path)
// unless it gives its own; globals are put back even when a test fails.
let openSpy: ReturnType<typeof vi.spyOn>
beforeEach(() => {
  openSpy = vi.spyOn(window, 'open').mockReturnValue(null)
})
afterEach(() => {
  openSpy.mockRestore()
  vi.unstubAllGlobals()
  Reflect.deleteProperty(navigator, 'clipboard')
})

beforeEach(() => {
  state.switchState = true
  state.listings = { data: [listing('L1', 'casa', 'Los Ejidos', 185000), listing('L2', 'casa', 'El Chipe', 240000)], isLoading: false }
  state.reports = { data: [], isLoading: false, error: null, refetch: vi.fn(() => Promise.resolve()) }
  svc.create.mockReset()
  svc.setEnabled.mockReset()
  kit.copy.mockClear()
  kit.open.mockClear()
})

describe('OwnerReportsPage — the switch', () => {
  it('off: no page — back to Analítica', () => {
    state.switchState = false
    renderPage()
    expect(screen.getByText('ANALITICA')).toBeTruthy()
  })
  it('loading: neither the page nor a redirect', () => {
    state.switchState = 'loading'
    renderPage()
    expect(screen.queryByText('ANALITICA')).toBeNull()
    expect(screen.queryByText('Nuevo informe para un dueño')).toBeNull()
  })
  it('on: titled "Informe para el dueño", the concept\'s two cards and its note', () => {
    renderPage()
    expect(state.meta).toEqual({ title: 'Informe para el dueño' })
    expect(screen.getByRole('heading', { name: 'Nuevo informe para un dueño' })).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Tus informes' })).toBeTruthy()
    // Filler removed (design review 2026-12-12): the page updating itself is said in the WhatsApp message.
    expect(screen.queryByText('Una página que se actualiza sola.')).toBeNull()
    expect(screen.getByText('Verás cuándo lo abre.')).toBeTruthy()
  })
})

describe('Nuevo informe para un dueño', () => {
  it('"Qué incluye": the five parts, all on but "Desde dónde la abrieron"', () => {
    renderPage()
    const on = (name: string) => screen.getByRole('switch', { name }).getAttribute('aria-checked')
    expect(on('Se mostró, la abrieron, la guardaron y WhatsApp')).toBe('true')
    expect(on('La línea por día')).toBe('true')
    expect(on('Búsquedas del mapa')).toBe('true')
    expect(on('Precio por m² en la zona')).toBe('true')
    expect(on('Desde dónde la abrieron')).toBe('false')
  })

  it('the listing comes from ?propiedad= when it is one of mine', () => {
    renderPage('/app/analitica/informes?propiedad=L2')
    expect((screen.getByLabelText('Propiedad') as HTMLSelectElement).value).toBe('L2')
    expect(screen.getByRole('option', { name: 'Casa en El Chipe · US$ 240,000' })).toBeTruthy()
  })

  it('listings the owner screen has no numbers for are not offered', () => {
    state.listings = { data: [listing('L1', 'casa', 'Los Ejidos', 185000), listing('LX', 'casa', 'Piura', 1, 'pending')], isLoading: false }
    renderPage()
    expect(screen.queryByRole('option', { name: /Piura/ })).toBeNull()
  })

  it('COPIAR ENLACE makes the report and copies its link on this site\'s own host', async () => {
    svc.create.mockResolvedValue({ ok: true, reportId: 'R9', path: '/informe/R9', senderKey: 'S9' })
    renderPage('/app/analitica/informes?propiedad=L1')
    fireEvent.change(screen.getByLabelText('Nombre del dueño'), { target: { value: 'Carlos Ruiz' } })
    fireEvent.click(screen.getByRole('button', { name: 'Copiar enlace' }))
    await waitFor(() => expect(kit.copy).toHaveBeenCalledWith(`${window.location.origin}/informe/R9`))
    expect(svc.create).toHaveBeenCalledWith(expect.objectContaining({
      uid: 'me',
      listingId: 'L1',
      ownerName: 'Carlos Ruiz',
      include: { numbers: true, daily: true, searches: true, pricePerM2: true, places: false },
      period: 30,
    }))
    expect(state.reports.refetch).toHaveBeenCalled()
    expect(await screen.findByText('Enlace copiado')).toBeTruthy()
    // The ready panel: the link, and the sender's own look at it.
    expect(screen.getByText(`${window.location.origin}/informe/R9`)).toBeTruthy()
    // A button, never a link whose address (key after #) could be copied to the owner.
    expect(screen.queryByRole('link', { name: /Ver informe/ })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /Ver informe/ }))
    expect(kit.open).toHaveBeenCalledWith(`${window.location.origin}/informe/R9#S9`)
  })

  it('ENVIAR POR WHATSAPP opens WhatsApp with the message and the link', async () => {
    svc.create.mockResolvedValue({ ok: true, reportId: 'R9', path: '/informe/R9', senderKey: 'S9' })
    renderPage('/app/analitica/informes?propiedad=L1')
    fireEvent.change(screen.getByLabelText('Nombre del dueño'), { target: { value: 'Carlos Ruiz' } })
    fireEvent.click(screen.getByRole('button', { name: 'Enviar por WhatsApp' }))
    await waitFor(() => expect(kit.open).toHaveBeenCalled())
    const url = decodeURIComponent(String((kit.open.mock.calls[0] as unknown[])[0]))
    expect(url).toContain('Hola Carlos, este es el informe de tu casa en Los Ejidos en Oqupa.')
    expect(url).toContain(`${window.location.origin}/informe/R9`)
  })

  it('a second click while it is being made makes one report', async () => {
    let resolve: (v: unknown) => void = () => {}
    svc.create.mockReturnValue(new Promise((r) => { resolve = r }))
    renderPage()
    const copy = screen.getByRole('button', { name: 'Copiar enlace' })
    fireEvent.click(copy)
    fireEvent.click(copy)
    fireEvent.click(screen.getByRole('button', { name: 'Enviar por WhatsApp' }))
    resolve({ ok: true, reportId: 'R9', path: '/informe/R9', senderKey: 'S9' })
    await waitFor(() => expect(kit.copy).toHaveBeenCalled())
    expect(svc.create).toHaveBeenCalledTimes(1)
  })

  it('a refusal says the server\'s sentence and copies nothing', async () => {
    svc.create.mockResolvedValue({ ok: false, code: 'invalid', message: 'Esta publicación no puede tener informe ahora.' })
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Copiar enlace' }))
    expect((await screen.findByRole('alert')).textContent).toContain('Esta publicación no puede tener informe ahora.')
    expect(kit.copy).not.toHaveBeenCalled()
  })

  it('a retry after a failure reuses the request key; a change to the form takes a new one', async () => {
    svc.create.mockResolvedValue({ ok: false, code: 'error', message: 'No pudimos crear el informe. Vuelve a intentarlo.' })
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Copiar enlace' }))
    await screen.findByRole('alert')
    fireEvent.click(screen.getByRole('button', { name: 'Copiar enlace' }))
    await waitFor(() => expect(svc.create).toHaveBeenCalledTimes(2))
    const keyOf = (i: number) => (svc.create.mock.calls[i]?.[0] as { idempotencyKey: string }).idempotencyKey
    expect(keyOf(1)).toBe(keyOf(0))
    fireEvent.change(screen.getByLabelText('Nombre del dueño'), { target: { value: 'Ana' } })
    fireEvent.click(screen.getByRole('button', { name: 'Copiar enlace' }))
    await waitFor(() => expect(svc.create).toHaveBeenCalledTimes(3))
    expect(keyOf(2)).not.toBe(keyOf(0))
  })

  it('with every part off it says so before asking the server', () => {
    renderPage()
    for (const name of ['Se mostró, la abrieron, la guardaron y WhatsApp', 'La línea por día', 'Búsquedas del mapa', 'Precio por m² en la zona']) {
      fireEvent.click(screen.getByRole('switch', { name }))
    }
    fireEvent.click(screen.getByRole('button', { name: 'Copiar enlace' }))
    expect(screen.getByRole('alert').textContent).toContain('Elige al menos una parte para el informe.')
    expect(svc.create).not.toHaveBeenCalled()
  })

  it('an address naming a listing that cannot have a report says so instead of silently picking another', () => {
    renderPage('/app/analitica/informes?propiedad=NOPE')
    expect(screen.getByText('La propiedad que abriste no puede tener informe. Elige otra.')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Propiedad'), { target: { value: 'L2' } })
    expect(screen.queryByText('La propiedad que abriste no puede tener informe. Elige otra.')).toBeNull()
  })

  it('the note also leaves once Enviar de nuevo fills the form', () => {
    state.reports.data = [report({ id: 'R2', listingId: 'L2', availableUntil: new Date(Date.now() - DAY) })]
    renderPage('/app/analitica/informes?propiedad=NOPE')
    fireEvent.click(screen.getByRole('button', { name: 'Enviar de nuevo' }))
    expect(screen.queryByText('La propiedad que abriste no puede tener informe. Elige otra.')).toBeNull()
  })

  it('Enviar de nuevo does nothing while a report is being made', async () => {
    state.reports.data = [report({ id: 'R2', listingId: 'L2', ownerName: 'Jaime Ruiz', availableUntil: new Date(Date.now() - DAY) })]
    let resolve: (v: unknown) => void = () => {}
    svc.create.mockReturnValue(new Promise((r) => { resolve = r }))
    renderPage('/app/analitica/informes?propiedad=L1')
    fireEvent.click(screen.getByRole('button', { name: 'Copiar enlace' }))
    fireEvent.click(screen.getByRole('button', { name: 'Enviar de nuevo' }))
    expect((screen.getByLabelText('Propiedad') as HTMLSelectElement).value).toBe('L1')
    expect((screen.getByLabelText('Nombre del dueño') as HTMLInputElement).value).toBe('')
    resolve({ ok: true, reportId: 'R9', path: '/informe/R9', senderKey: 'S9' })
    await waitFor(() => expect(kit.copy).toHaveBeenCalled())
  })

  describe('inside the tap (real browsers)', () => {
    it('WhatsApp: an empty window opens at once and is sent on once the link exists', async () => {
      const win = { opener: {}, location: { href: 'about:blank' }, close: vi.fn() }
      const open = openSpy.mockReturnValue(win as unknown as Window)
      let resolve: (v: unknown) => void = () => {}
      svc.create.mockReturnValue(new Promise((r) => { resolve = r }))
      renderPage('/app/analitica/informes?propiedad=L1')
      fireEvent.click(screen.getByRole('button', { name: 'Enviar por WhatsApp' }))
      expect(open).toHaveBeenCalledWith('about:blank', '_blank')
      expect(win.opener).toBeNull()
      resolve({ ok: true, reportId: 'R9', path: '/informe/R9', senderKey: 'S9' })
      await waitFor(() => expect(win.location.href).toContain('https://wa.me/?text='))
      expect(decodeURIComponent(win.location.href)).toContain(`${window.location.origin}/informe/R9`)
      expect(win.close).not.toHaveBeenCalled()
      expect(kit.open).not.toHaveBeenCalled()
    })

    it('WhatsApp: a refused report closes the empty window', async () => {
      const win = { opener: {}, location: { href: 'about:blank' }, close: vi.fn() }
      openSpy.mockReturnValue(win as unknown as Window)
      svc.create.mockResolvedValue({ ok: false, code: 'invalid', message: 'Esta publicación no puede tener informe ahora.' })
      renderPage()
      fireEvent.click(screen.getByRole('button', { name: 'Enviar por WhatsApp' }))
      await screen.findByRole('alert')
      expect(win.close).toHaveBeenCalled()
    })

    it('Copiar enlace: the clipboard is handed the link to come inside the tap', async () => {
      const writes: Array<Promise<Blob>> = []
      class FakeItem { constructor(public items: Record<string, Promise<Blob>>) { writes.push(items['text/plain']!) } }
      vi.stubGlobal('ClipboardItem', FakeItem)
      const write = vi.fn((_items: unknown[]) => Promise.all(writes).then(() => undefined))
      Object.defineProperty(navigator, 'clipboard', { value: { write }, configurable: true })
      let resolve: (v: unknown) => void = () => {}
      svc.create.mockReturnValue(new Promise((r) => { resolve = r }))
      renderPage()
      fireEvent.click(screen.getByRole('button', { name: 'Copiar enlace' }))
      expect(write).toHaveBeenCalledTimes(1)
      resolve({ ok: true, reportId: 'R9', path: '/informe/R9', senderKey: 'S9' })
      expect(await screen.findByText('Enlace copiado')).toBeTruthy()
      expect(await writes[0]!.then((b) => b.text())).toBe(`${window.location.origin}/informe/R9`)
      expect(kit.copy).not.toHaveBeenCalled()
    })
  })

  it('a company listing is not offered (its report belongs to the inmobiliaria\'s list)', () => {
    const company = listing('LC', 'casa', 'Castilla', 99000)
    ;(company.listing as Record<string, unknown>).inmId = 'inm1'
    state.listings = { data: [listing('L1', 'casa', 'Los Ejidos', 185000), company], isLoading: false }
    renderPage()
    expect(screen.queryByRole('option', { name: /Castilla/ })).toBeNull()
  })

  it('the form cannot change while the report is being made', async () => {
    let resolve: (v: unknown) => void = () => {}
    svc.create.mockReturnValue(new Promise((r) => { resolve = r }))
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Copiar enlace' }))
    expect(screen.getByLabelText('Nombre del dueño').matches(':disabled')).toBe(true)
    resolve({ ok: true, reportId: 'R9', path: '/informe/R9', senderKey: 'S9' })
    await waitFor(() => expect(screen.getByLabelText('Nombre del dueño').matches(':disabled')).toBe(false))
  })

  it('the name is checked as the server keeps it (extra spaces do not count)', async () => {
    svc.create.mockResolvedValue({ ok: true, reportId: 'R9', path: '/informe/R9', senderKey: 'S9' })
    renderPage()
    fireEvent.change(screen.getByLabelText('Nombre del dueño'), { target: { value: `  ${'a'.repeat(30)}${' '.repeat(40)}${'b'.repeat(29)} ` } })
    fireEvent.click(screen.getByRole('button', { name: 'Copiar enlace' }))
    await waitFor(() => expect(svc.create).toHaveBeenCalled())
    expect((svc.create.mock.calls[0]?.[0] as { ownerName: string }).ownerName).toBe(`A${'a'.repeat(29)} B${'b'.repeat(28)}`)
  })

  it('no listings: says to publish first', () => {
    state.listings = { data: [], isLoading: false }
    renderPage()
    expect(screen.getByText('Cuando publiques una propiedad, podrás enviar su informe.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Copiar enlace' })).toBeNull()
  })
})

describe('Tus informes', () => {
  it('each row: the listing, who it is for, when it was made, opened or not', () => {
    state.reports.data = [
      report({ id: 'R1', opens: 3, lastOpenedAt: new Date(Date.now() - 2 * DAY) }),
      report({ id: 'R2', listingId: 'L2', ownerName: 'Rosa Mendoza' }),
    ]
    renderPage()
    const rows = within(screen.getByRole('list', { name: 'Tus informes' })).getAllByRole('listitem')
    expect(rows).toHaveLength(2)
    expect(rows[0]!.textContent).toContain('Casa en Los Ejidos')
    expect(rows[0]!.textContent).toContain('Para Carlos Ruiz')
    expect(rows[0]!.textContent).toMatch(/Creado \S+ \d+ \w+/)
    expect(rows[0]!.textContent).toContain('Se abrió 3 veces')
    expect(rows[0]!.textContent).toContain('última:')
    expect(rows[1]!.textContent).toContain('Casa en El Chipe')
    expect(rows[1]!.textContent).toContain('Aún no se abre')
  })

  it('a report switched off says "Apagado el …"; one past its 90 days says "Venció el …" with no switch, and offers Enviar de nuevo', () => {
    state.reports.data = [
      report({ id: 'R1', enabled: false, disabledAt: new Date(Date.now() - DAY) }),
      report({ id: 'R2', listingId: 'L2', ownerName: 'Jaime Ruiz', availableUntil: new Date(Date.now() - DAY), period: 90, include: { numbers: true, daily: false, searches: true, pricePerM2: true, places: true } }),
    ]
    renderPage()
    const rows = within(screen.getByRole('list', { name: 'Tus informes' })).getAllByRole('listitem')
    expect(rows[0]!.textContent).toContain('Apagado el')
    expect(within(rows[0]!).getByRole('switch').getAttribute('aria-checked')).toBe('false')
    expect(rows[1]!.textContent).toContain('Venció el')
    expect(within(rows[1]!).queryByRole('switch')).toBeNull()
    fireEvent.click(within(rows[1]!).getByRole('button', { name: 'Enviar de nuevo' }))
    expect((screen.getByLabelText('Propiedad') as HTMLSelectElement).value).toBe('L2')
    expect((screen.getByLabelText('Nombre del dueño') as HTMLInputElement).value).toBe('Jaime Ruiz')
    expect(screen.getByRole('radio', { name: '90 días' }).getAttribute('aria-checked')).toBe('true')
    expect(screen.getByRole('switch', { name: 'La línea por día' }).getAttribute('aria-checked')).toBe('false')
    expect(screen.getByRole('switch', { name: 'Desde dónde la abrieron' }).getAttribute('aria-checked')).toBe('true')
  })

  it('Enviar de nuevo for a property no longer mine fills nothing in (never the old owner on another house)', async () => {
    state.reports.data = [report({ id: 'R2', listingId: 'GONE', ownerName: 'Jaime Ruiz', availableUntil: new Date(Date.now() - DAY) })]
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Enviar de nuevo' }))
    expect((screen.getByLabelText('Nombre del dueño') as HTMLInputElement).value).toBe('')
    expect(await screen.findByText('Esa propiedad ya no puede tener informe.')).toBeTruthy()
  })

  it('the switch sends the version on screen and reads the list again', async () => {
    state.reports.data = [report({ id: 'R1', version: 4 })]
    svc.setEnabled.mockResolvedValue({ ok: true, version: 5 })
    renderPage()
    fireEvent.click(screen.getByRole('switch', { name: 'Informe de Casa en Los Ejidos para Carlos Ruiz' }))
    await waitFor(() => expect(svc.setEnabled).toHaveBeenCalledWith(expect.objectContaining({
      uid: 'me', reportId: 'R1', enabled: false, expectedVersion: 4,
    })))
    await waitFor(() => expect(state.reports.refetch).toHaveBeenCalled())
    expect(await screen.findByText('Informe apagado')).toBeTruthy()
  })

  it('a refused switch slides back and says the server\'s sentence', async () => {
    state.reports.data = [report({ id: 'R1' })]
    svc.setEnabled.mockResolvedValue({ ok: false, code: 'invalid', message: 'El informe ya está apagado.' })
    renderPage()
    const sw = screen.getByRole('switch', { name: 'Informe de Casa en Los Ejidos para Carlos Ruiz' })
    fireEvent.click(sw)
    expect(await screen.findByText('El informe ya está apagado.')).toBeTruthy()
    await waitFor(() => expect(sw.getAttribute('aria-checked')).toBe('true'))
  })

  it('a refusal because it was already switched elsewhere: the list is read again, no complaint', async () => {
    state.reports.data = [report({ id: 'R1' })]
    svc.setEnabled.mockResolvedValue({ ok: false, code: 'invalid', message: 'El informe ya está apagado.' })
    state.reports.refetch = vi.fn(() => Promise.resolve({ data: [report({ id: 'R1', enabled: false, disabledAt: new Date() })] }) as never)
    renderPage()
    fireEvent.click(screen.getByRole('switch', { name: 'Informe de Casa en Los Ejidos para Carlos Ruiz' }))
    await waitFor(() => expect(state.reports.refetch).toHaveBeenCalled())
    expect(screen.queryByText('El informe ya está apagado.')).toBeNull()
    expect(screen.queryByText('No se pudo guardar')).toBeNull()
  })

  it('the menu: Ver informe opens the sender\'s preview (key after #); copy and WhatsApp only while it is on', () => {
    state.reports.data = [report({ id: 'R1' }), report({ id: 'R2', listingId: 'L2', enabled: false, disabledAt: new Date() })]
    renderPage()
    const rows = within(screen.getByRole('list', { name: 'Tus informes' })).getAllByRole('listitem')
    fireEvent.click(within(rows[0]!).getByRole('button', { name: 'Más acciones' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Ver informe' }))
    expect(kit.open).toHaveBeenCalledWith(`${window.location.origin}/informe/R1#SK1`)
    fireEvent.click(within(rows[0]!).getByRole('button', { name: 'Más acciones' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Copiar enlace' }))
    expect(kit.copy).toHaveBeenCalledWith(`${window.location.origin}/informe/R1`)
    fireEvent.click(within(rows[1]!).getByRole('button', { name: 'Más acciones' }))
    expect(screen.queryByRole('menuitem', { name: 'Copiar enlace' })).toBeNull()
    expect(screen.getByRole('menuitem', { name: 'Ver informe' })).toBeTruthy()
  })

  it('REP-01: «Informe en PDF» in the menu opens the PDF window for that report, on its own period', () => {
    state.reports.data = [report({ id: 'R1', period: 90 }), report({ id: 'R3', listingId: 'GONE' })]
    renderPage()
    const rows = within(screen.getByRole('list', { name: 'Tus informes' })).getAllByRole('listitem')
    expect(screen.queryByTestId('pdf-dialog')).toBeNull()
    fireEvent.click(within(rows[0]!).getByRole('button', { name: 'Más acciones' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Informe en PDF' }))
    expect(screen.getByTestId('pdf-dialog').textContent).toBe('R1|Casa en Los Ejidos|Carlos Ruiz|90')
    // A property no longer among mine: no PDF (the server would refuse it).
    fireEvent.click(within(rows[1]!).getByRole('button', { name: 'Más acciones' }))
    expect(screen.queryByRole('menuitem', { name: 'Informe en PDF' })).toBeNull()
  })

  it('a listing no longer among mine still lists its report', () => {
    state.reports.data = [report({ id: 'R1', listingId: 'GONE' })]
    renderPage()
    expect(screen.getByRole('list', { name: 'Tus informes' }).textContent).toContain('Propiedad que ya no está')
  })

  it('rules flag off: the list says it is not available yet', () => {
    state.reports = { data: undefined, isLoading: false, error: { code: 'permission-denied' }, refetch: vi.fn(() => Promise.resolve()) }
    renderPage()
    expect(screen.getByText('Tus informes todavía no están disponibles')).toBeTruthy()
  })

  it('no reports yet: one line', () => {
    renderPage()
    expect(screen.getByText('Aquí verás cada informe que envíes y cuándo se abre.')).toBeTruthy()
  })
})
