// @vitest-environment jsdom
// PUB-29 gate, the queue (concept M2): pre-checked by machine, «no habido» in
// red, the waiting tab, TOMAR — and a teammate without Verificar gets nothing.
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, fireEvent, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { list, row } from './fixtures'

const api = vi.hoisted(() => ({ list: vi.fn(), take: vi.fn(), release: vi.fn() }))
const who = vi.hoisted(() => ({ email: 'vero@test.oqupa' }))
vi.mock('../opsApi', async (orig) => ({ ...(await orig<typeof import('../opsApi')>()), opsApi: api }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: () => ({ user: { email: who.email }, isLoading: false, isInitialized: true }) }))
vi.mock('@/app/features/access/people', async (orig) => (await import('./peopleMock')).peopleMock(orig as never))

import RucQueuePage from '../pages/RucQueuePage'
import { OpsError } from '../opsApi'

const FAKE_RUC_A = '20000000001'
const FAKE_RUC_B = '20000000028'
const ok = (over = {}) => ({ name: 'Norte Hogar', ruc: FAKE_RUC_A, requester: 'Gabriela Ojeda', phoneVerified: true, check: 'ok' as const, estado: 'ACTIVO', condicion: 'HABIDO', padronDate: '2026-12-14', ...over })

function open() {
  return render(<MemoryRouter><RucQueuePage /></MemoryRouter>)
}

beforeEach(() => {
  for (const f of Object.values(api)) f.mockReset()
  who.email = 'vero@test.oqupa'
})

describe('Verificar RUC · la cola', () => {
  it('shows each RUC pre-checked; «no habido» is red; MVCS cases are not here', async () => {
    api.list.mockResolvedValue(list('verification', [
      row({ caseId: 'ruc.check_a', kind: 'ruc.check', subject: { type: 'inmobiliaria', id: 'a' }, ruc: ok() }),
      row({ caseId: 'ruc.check_b', kind: 'ruc.check', subject: { type: 'inmobiliaria', id: 'b' }, ruc: ok({ name: 'Grupo Tallán', ruc: FAKE_RUC_B, requester: 'Rosa Chunga', check: 'not_ok', condicion: 'NO HABIDO', phoneVerified: false }) }),
      row({ caseId: 'mvcs.check_u1', kind: 'mvcs.check', subject: { type: 'user', id: 'u1' } }),
    ]))
    open()
    expect(api.list).toHaveBeenCalledWith('verification')
    const table = await screen.findByRole('table')
    expect(within(table).getByText('Norte Hogar')).toBeDefined()
    expect(within(table).getByText(FAKE_RUC_A)).toBeDefined()
    expect(within(table).getByText('Gabriela Ojeda')).toBeDefined()
    const bad = within(table).getByText('Activo · No habido')
    expect(bad.parentElement!.className).toMatch(/text-error-strong/)
    expect(within(table).getByText('Activo · Habido').parentElement!.className).toMatch(/text-green-d/)
    expect(screen.queryByText(/u1/)).toBeNull()
    expect(screen.getByRole('tab', { name: 'Por revisar · 2' })).toBeDefined()
  })

  it('a padrón that never answered is never shown as fine', async () => {
    api.list.mockResolvedValue(list('verification', [
      row({ caseId: 'ruc.check_c', kind: 'ruc.check', subject: { type: 'inmobiliaria', id: 'c' }, ruc: ok({ check: 'unchecked', estado: null, condicion: null }) }),
    ]))
    open()
    expect((await screen.findAllByText('Sin padrón: revisar a mano')).length).toBeGreaterThan(0)
    expect(screen.queryByText(/Habido/)).toBeNull()
  })

  it('a case waiting for a document moves to its own tab, with its clock stopped', async () => {
    api.list.mockResolvedValue(list('verification', [
      row({ caseId: 'ruc.check_a', kind: 'ruc.check', subject: { type: 'inmobiliaria', id: 'a' }, ruc: ok() }),
      row({ caseId: 'ruc.check_w', kind: 'ruc.check', subject: { type: 'inmobiliaria', id: 'w' }, waiting: true, ruc: ok({ name: 'Casa Piura' }) }),
    ]))
    open()
    fireEvent.click(await screen.findByRole('tab', { name: 'Esperando un documento · 1' }))
    const table = screen.getByRole('table')
    expect(within(table).getByText('Casa Piura')).toBeDefined()
    expect(within(table).getByText('Esperando un documento')).toBeDefined()
    expect(within(table).queryByText('Norte Hogar')).toBeNull()
  })

  it('TOMAR takes the case and reloads the queue', async () => {
    api.list.mockResolvedValue(list('verification', [
      row({ caseId: 'ruc.check_a', kind: 'ruc.check', subject: { type: 'inmobiliaria', id: 'a' }, ruc: ok() }),
    ]))
    api.take.mockResolvedValue({ status: 'taken', caseId: 'ruc.check_a', version: 2 })
    open()
    const table = await screen.findByRole('table')
    fireEvent.click(within(table).getByRole('button', { name: 'Tomar: Norte Hogar' }))
    expect(api.take).toHaveBeenCalledWith('ruc.check_a')
    expect(await screen.findByText('Tomaste el caso.')).toBeDefined()
    expect(api.list).toHaveBeenCalledTimes(2)
  })

  it('the server refuses someone without Verificar: no rows, no RUC', async () => {
    who.email = 'vale@test.oqupa'
    api.list.mockRejectedValue(new OpsError('permission-denied', 'No tienes acceso a esta página.'))
    open()
    expect(await screen.findByText('No tienes acceso a esta página')).toBeDefined()
    expect(screen.queryByRole('table')).toBeNull()
  })

  it('a row the server could not detail still shows, by its subject', async () => {
    api.list.mockResolvedValue(list('verification', [row({ caseId: 'ruc.check_z', kind: 'ruc.check', subject: { type: 'inmobiliaria', id: 'z' } })]))
    open()
    const table = await screen.findByRole('table')
    expect(within(table).getByText('Inmobiliaria z')).toBeDefined()
  })
})
