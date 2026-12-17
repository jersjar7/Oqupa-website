// @vitest-environment jsdom
// PUB-28 gate: a teammate sees only their own areas in Hoy; TOMAR takes a
// case, and a second person sees it held. Plus the shared states.
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, waitFor, within, fireEvent } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { list, row } from './fixtures'

const api = vi.hoisted(() => ({ list: vi.fn(), take: vi.fn(), release: vi.fn() }))
const who = vi.hoisted(() => ({ email: 'vale@test.oqupa' }))
vi.mock('../opsApi', async (orig) => ({ ...(await orig<typeof import('../opsApi')>()), opsApi: api }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: () => ({ user: { email: who.email }, isLoading: false, isInitialized: true }) }))
vi.mock('@/app/features/access/people', async (orig) => (await import('./peopleMock')).peopleMock(orig as never))

import HoyPage from '../pages/HoyPage'
import { OpsError } from '../opsApi'

const HOUR = 3600_000
function renderPage(path = '/app/equipo-oqupa') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/app/equipo-oqupa" element={<HoyPage />} />
        <Route path="/app/equipo-oqupa/caso/:caseId" element={<div data-testid="caso" />} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  for (const f of Object.values(api)) f.mockReset()
  who.email = 'vale@test.oqupa'
})

describe('Hoy', () => {
  it('asks the server only for the queues of the person’s own areas', async () => {
    api.list.mockImplementation(async (area: string) => list(area, []))
    renderPage()
    await waitFor(() => expect(api.list).toHaveBeenCalledTimes(2))
    expect(api.list.mock.calls.map((c) => c[0]).sort()).toEqual(['moderation', 'privacy'])
    // Colas lists those two, nothing in grey for the others.
    // Once in Colas, once as its tab (PUB-35, Moderar holds it).
    expect((await screen.findAllByText('Reportes y retiros')).length).toBe(2)
    expect(screen.getByRole('link', { name: 'Reportes y retiros' }).getAttribute('href')).toBe('/app/equipo-oqupa/reportes')
    expect(screen.getByText('Pedidos de datos')).toBeDefined()
    expect(screen.queryByText('Revisión de identidad')).toBeNull()
    expect(screen.queryByText('Libro de Reclamaciones')).toBeNull()
  })

  it('orders every case strictly by its deadline, across queues, overdue first', async () => {
    const late = row({ caseId: 'report_late', subject: { type: 'listing', id: 'late' }, dueAt: Date.now() - HOUR })
    const soon = row({ caseId: 'data.access_u1', kind: 'data.access', subject: { type: 'user', id: 'u1' }, dueAt: Date.now() + HOUR })
    const later = row({ caseId: 'takedown_x', kind: 'takedown', subject: { type: 'listing', id: 'x' }, dueAt: Date.now() + 50 * HOUR })
    api.list.mockImplementation(async (area: string) => list(area, area === 'moderation' ? [later, late] : [soon]))
    renderPage()
    await screen.findByText('Publicación late')
    const items = within(screen.getByRole('region', { name: 'Lo que vence primero' })).getAllByRole('listitem')
    expect(items.map((li) => li.textContent)).toEqual([
      expect.stringContaining('Publicación late'),
      expect.stringContaining('Persona u1'),
      expect.stringContaining('Publicación x'),
    ])
    expect(within(items[0]!).getByText('Vencido')).toBeDefined()
    // The stats agree with the rows.
    expect(screen.getByText('Por revisar').nextSibling?.textContent).toBe('3')
    expect(screen.getByText('Vencidos').nextSibling?.textContent).toBe('1')
  })

  it('shows the first six and «Ver los N» for the rest', async () => {
    const rows = Array.from({ length: 8 }, (_, i) => row({ dueAt: Date.now() + (i + 1) * HOUR }))
    api.list.mockImplementation(async (area: string) => list(area, area === 'moderation' ? rows : []))
    renderPage()
    await screen.findByText(rows[0]!.subject!.type === 'listing' ? `Publicación ${rows[0]!.subject!.id}` : '')
    expect(within(screen.getByRole('region', { name: 'Lo que vence primero' })).getAllByRole('listitem')).toHaveLength(6)
    fireEvent.click(screen.getByRole('button', { name: /Ver los 8/ }))
    expect(within(screen.getByRole('region', { name: 'Lo que vence primero' })).getAllByRole('listitem')).toHaveLength(8)
  })

  it('TOMAR takes a free case; the row then shows the holder', async () => {
    const free = row({ caseId: 'report_free', subject: { type: 'listing', id: 'free' } })
    api.list.mockImplementation(async (area: string) => list(area, area === 'moderation' ? [free] : []))
    api.take.mockResolvedValue({ status: 'taken', caseId: 'report_free', version: 2 })
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: /Tomar: Reporte, Publicación free/ }))
    api.list.mockImplementation(async (area: string) => list(area, area === 'moderation' ? [{ ...free, holder: { email: 'vale@test.oqupa', mine: true }, version: 2 }] : []))
    expect(api.take).toHaveBeenCalledWith('report_free')
    expect(await screen.findByText('Tomaste el caso.')).toBeDefined()
    expect(await screen.findByText('Lo tienes tú')).toBeDefined()
    expect(screen.queryByRole('button', { name: /Tomar: Reporte, Publicación free/ })).toBeNull()
  })

  it('two people at once: the second is told who was first and sees the case held', async () => {
    who.email = 'renzo@test.oqupa'
    const free = row({ caseId: 'report_race', subject: { type: 'listing', id: 'race' } })
    api.list.mockImplementation(async (area: string) => list(area, [free]))
    api.take.mockResolvedValue({ status: 'held', caseId: 'report_race', holder: 'vale@test.oqupa' })
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: /Tomar: Reporte, Publicación race/ }))
    api.list.mockImplementation(async (area: string) => list(area, [{ ...free, holder: { email: 'vale@test.oqupa', mine: false }, version: 2 }]))
    expect(await screen.findByText('Valeria Chávez lo tomó un momento antes.')).toBeDefined()
    expect(await screen.findByText('Lo tiene Valeria Chávez')).toBeDefined()
    expect(api.list).toHaveBeenLastCalledWith('moderation')
  })

  it('a TOMAR reload never cancels another queue still loading, and keeps the rows on screen', async () => {
    const m = row({ caseId: 'report_first', subject: { type: 'listing', id: 'first' } })
    let resolvePrivacy: (v: unknown) => void = () => {}
    api.list.mockImplementation(async (area: string) => area === 'moderation'
      ? list(area, [m])
      : new Promise((res) => { resolvePrivacy = res }))
    api.take.mockResolvedValue({ status: 'taken', caseId: 'report_first', version: 2 })
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: /Tomar: Reporte, Publicación first/ }))
    expect(await screen.findByText('Tomaste el caso.')).toBeDefined()
    // The first load of Pedidos de datos lands after the reload of Reportes: it is kept.
    resolvePrivacy(list('privacy', [row({ caseId: 'data.access_late', kind: 'data.access', subject: { type: 'user', id: 'late' } })]))
    expect(await screen.findByText('Persona late')).toBeDefined()
    expect(screen.getByText('Publicación first')).toBeDefined()
  })

  it('one queue refused while the others load: that queue says so', async () => {
    api.list.mockImplementation(async (area: string) => {
      if (area === 'privacy') throw new OpsError('permission-denied', 'x')
      return list(area, [])
    })
    renderPage()
    expect(await screen.findByText('Sin acceso: el servidor no lo confirmó')).toBeDefined()
  })

  it('empty: «Nada por revisar»', async () => {
    api.list.mockImplementation(async (area: string) => list(area, []))
    renderPage()
    expect(await screen.findByText('Nada por revisar')).toBeDefined()
  })

  it('server error: «No pudimos cargar la cola» with REINTENTAR, which asks again', async () => {
    api.list.mockRejectedValue(new OpsError('internal', 'No pudimos cargar la cola.'))
    renderPage()
    expect(await screen.findByText('No pudimos cargar la cola')).toBeDefined()
    expect(screen.getByText('Los plazos siguen corriendo; no se pierde nada.')).toBeDefined()
    api.list.mockImplementation(async (area: string) => list(area, []))
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByText('Nada por revisar')).toBeDefined()
  })

  it('one queue failing keeps the others and says which', async () => {
    api.list.mockImplementation(async (area: string) => {
      if (area === 'privacy') throw new OpsError('unavailable', 'x')
      return list(area, [row({ caseId: 'report_ok', subject: { type: 'listing', id: 'ok' } })])
    })
    renderPage()
    expect(await screen.findByText('Publicación ok')).toBeDefined()
    expect(screen.getByText(/No pudimos cargar Pedidos de datos/)).toBeDefined()
  })

  it('switch off: the tools are dark', async () => {
    api.list.mockRejectedValue(new OpsError('failed-precondition', 'x'))
    renderPage()
    expect(await screen.findByText('Esta herramienta aún no está disponible')).toBeDefined()
  })

  it('areas with no queue: says so, and asks the server for nothing', async () => {
    who.email = 'ventas@test.oqupa'
    renderPage()
    expect(await screen.findByText('Tus áreas (Ventas) no tienen casos con plazo.')).toBeDefined()
    expect(api.list).not.toHaveBeenCalled()
  })

  it('?cola= shows one of the person’s queues; another area’s name is ignored', async () => {
    api.list.mockImplementation(async (area: string) => list(area, area === 'moderation'
      ? [row({ caseId: 'report_m', subject: { type: 'listing', id: 'm' } })]
      : [row({ caseId: 'data.access_p', kind: 'data.access', subject: { type: 'user', id: 'p' } })]))
    renderPage('/app/equipo-oqupa?cola=privacy')
    expect(await screen.findByText('Persona p')).toBeDefined()
    expect(screen.queryByText('Publicación m')).toBeNull()
    expect(screen.getByRole('heading', { name: 'Pedidos de datos' })).toBeDefined()
  })

  it('a row with a bounced e-mail or Didit not deleting says so', async () => {
    api.list.mockImplementation(async (area: string) => list(area, area === 'moderation'
      ? [row({ caseId: 'report_b', subject: { type: 'listing', id: 'b' }, bounced: { name: 'Raúl' } }), row({ caseId: 'report_d', subject: { type: 'listing', id: 'd' }, diditNotDeleted: true })]
      : []))
    renderPage()
    expect(await screen.findByText(/Publicación b · Correo rebotado/)).toBeDefined()
    expect(screen.getByText(/Publicación d · Didit no confirmó el borrado/)).toBeDefined()
  })
})
