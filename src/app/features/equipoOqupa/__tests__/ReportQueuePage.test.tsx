// @vitest-environment jsdom
// PUB-35 gate, the queue (concept M8, w-ops-reports): one row per listing
// with its reports counted, owner takedowns in their own tab, Reabiertos,
// TOMAR — and a teammate without Moderar gets nothing.
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, fireEvent, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { list, row } from './fixtures'
import type { ReportRowDetails } from '../opsApi'

const api = vi.hoisted(() => ({ list: vi.fn(), take: vi.fn(), release: vi.fn() }))
const who = vi.hoisted(() => ({ email: 'renzo@test.oqupa' }))
vi.mock('../opsApi', async (orig) => ({ ...(await orig<typeof import('../opsApi')>()), opsApi: api }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: () => ({ user: { email: who.email }, isLoading: false, isInitialized: true }) }))
vi.mock('@/app/features/access/people', async (orig) => (await import('./peopleMock')).peopleMock(orig as never))

import ReportQueuePage from '../pages/ReportQueuePage'
import { OpsError } from '../opsApi'

const det = (over: Partial<ReportRowDetails> = {}): ReportRowDetails => ({
  exists: true, label: 'Casa en venta en Castilla', price: 'US$ 120,000', round: 1, held: false,
  total: 3, accounts: 2, guests: 1, reasons: ['misleading_price', 'spam'], more: false, ...over,
})

function open() {
  return render(
    <MemoryRouter initialEntries={['/app/equipo-oqupa/reportes']}>
      <Routes>
        <Route path="/app/equipo-oqupa/reportes" element={<ReportQueuePage />} />
        <Route path="/app/equipo-oqupa/reportes/:caseId" element={<p>caso abierto</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  for (const f of Object.values(api)) f.mockReset()
  who.email = 'renzo@test.oqupa'
})

describe('Reportes y retiros · la cola', () => {
  it('asks only for Moderar and shows each listing with its reports counted and its main reason', async () => {
    api.list.mockResolvedValue(list('moderation', [
      row({ caseId: 'report_A', subject: { type: 'listing', id: 'A' }, report: det() }),
      row({ caseId: 'report_B', subject: { type: 'listing', id: 'B' }, report: det({ label: 'Departamento en alquiler en Piura', total: 1, accounts: 1, guests: 0, reasons: ['inappropriate_photos'] }) }),
    ]))
    open()
    expect(api.list).toHaveBeenCalledWith('moderation')
    const table = await screen.findByRole('table')
    expect(within(table).getByText('Casa en venta en Castilla')).toBeDefined()
    expect(within(table).getByText('Precio engañoso')).toBeDefined()
    expect(within(table).getByText('Reporte · 3')).toBeDefined()
    expect(within(table).getByText('Fotos inapropiadas')).toBeDefined()
    expect(screen.getByRole('tab', { name: 'Por revisar · 2' })).toBeDefined()
  })

  it('owner takedowns wait in their own tab; a case reported again after a decision is in Reabiertos', async () => {
    api.list.mockResolvedValue(list('moderation', [
      row({ caseId: 'report_A', subject: { type: 'listing', id: 'A' }, report: det() }),
      row({ caseId: 'takedown_T', kind: 'takedown', subject: { type: 'listing', id: 'T' }, report: det({ label: 'Casa en venta en Los Ejidos', reasons: ['not_authorised'], total: 1, accounts: 1, guests: 0 }) }),
      row({ caseId: 'report_R', subject: { type: 'listing', id: 'R' }, report: det({ label: 'Terreno en venta en Sullana', round: 2 }) }),
    ]))
    open()
    expect(await screen.findByRole('tab', { name: 'Por revisar · 1' })).toBeDefined()
    fireEvent.click(screen.getByRole('tab', { name: 'Esperando al que publicó · 1' }))
    let table = screen.getByRole('table')
    expect(within(table).getByText('Casa en venta en Los Ejidos')).toBeDefined()
    expect(within(table).getByText('Retiro por el dueño')).toBeDefined()
    expect(within(table).queryByText('Casa en venta en Castilla')).toBeNull()
    fireEvent.click(screen.getByRole('tab', { name: 'Reabiertos · 1' }))
    table = screen.getByRole('table')
    expect(within(table).getByText('Terreno en venta en Sullana')).toBeDefined()
  })

  it('RE-01: a corrected listing back for review says so on its row (in Reabiertos)', async () => {
    api.list.mockResolvedValue(list('moderation', [
      row({ caseId: 'report_C', subject: { type: 'listing', id: 'C' }, report: det({ label: 'Casa en venta en Piura', round: 2, held: true, rereview: true, total: 0, accounts: 0, guests: 0, reasons: [] }) }),
    ]))
    open()
    fireEvent.click(await screen.findByRole('tab', { name: 'Reabiertos · 1' }))
    const table = screen.getByRole('table')
    expect(within(table).getByText('Corregida: revisar de nuevo')).toBeDefined()
    expect(within(table).queryByText('Ya no se muestra')).toBeNull()
  })

  it('TOMAR takes the case and reloads the queue', async () => {
    api.list.mockResolvedValue(list('moderation', [row({ caseId: 'report_A', subject: { type: 'listing', id: 'A' }, report: det() })]))
    api.take.mockResolvedValue({ status: 'taken', caseId: 'report_A', version: 2 })
    open()
    const table = await screen.findByRole('table')
    fireEvent.click(within(table).getByRole('button', { name: 'Tomar: Casa en venta en Castilla' }))
    expect(api.take).toHaveBeenCalledWith('report_A')
    expect(await screen.findByText('Tomaste el caso.')).toBeDefined()
    expect(api.list).toHaveBeenCalledTimes(2)
  })

  it('a row the server could not describe still shows, by its listing code', async () => {
    api.list.mockResolvedValue(list('moderation', [row({ caseId: 'report_Z9', subject: { type: 'listing', id: 'Z9' } })]))
    open()
    const table = await screen.findByRole('table')
    expect(within(table).getByText('Publicación Z9')).toBeDefined()
  })

  it('a closed case opens from the listing\'s link (to bring a removed listing back)', async () => {
    api.list.mockResolvedValue(list('moderation', []))
    open()
    expect(await screen.findByText('Nada por revisar')).toBeDefined()
    const field = screen.getByLabelText('Código o enlace de la publicación')
    fireEvent.change(field, { target: { value: 'https://oqupa.com/property/AbC123' } })
    fireEvent.click(screen.getByRole('button', { name: 'Abrir' }))
    expect(await screen.findByText('caso abierto')).toBeDefined()
  })

  it('the server refuses someone without Moderar: no rows', async () => {
    who.email = 'vero@test.oqupa'
    api.list.mockRejectedValue(new OpsError('permission-denied', 'No tienes acceso a esta página.'))
    open()
    expect(await screen.findByText('No tienes acceso a esta página')).toBeDefined()
    expect(screen.queryByRole('table')).toBeNull()
    expect(screen.queryByLabelText('Código o enlace de la publicación')).toBeNull()
  })
})
