// @vitest-environment jsdom
// PUB-36, the queue: data requests with their business days left, filters by
// kind, TOMAR, and nothing for someone without Privacidad.
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, fireEvent, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { list, row } from './fixtures'

const api = vi.hoisted(() => ({ list: vi.fn(), take: vi.fn(), release: vi.fn() }))
const who = vi.hoisted(() => ({ email: 'vale@test.oqupa' }))
vi.mock('../opsApi', async (orig) => ({ ...(await orig<typeof import('../opsApi')>()), opsApi: api }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: () => ({ user: { email: who.email }, isLoading: false, isInitialized: true }) }))
vi.mock('@/app/features/access/people', async (orig) => (await import('./peopleMock')).peopleMock(orig as never))

import DatosQueuePage from '../pages/DatosQueuePage'
import { OpsError } from '../opsApi'

const open = () => render(<MemoryRouter><DatosQueuePage /></MemoryRouter>)
const access = (over = {}) => row({ caseId: 'data.access_u1', kind: 'data.access', subject: { type: 'user', id: 'u1' }, businessDaysLeft: 18, ...over })
const deletion = (over = {}) => row({ caseId: 'data.deletion_u2', kind: 'data.deletion', subject: { type: 'user', id: 'u2' }, businessDaysLeft: -1, dueAt: Date.now() - 3600_000, ...over })

beforeEach(() => {
  for (const f of Object.values(api)) f.mockReset()
  who.email = 'vale@test.oqupa'
})

describe('Pedidos de datos · la cola', () => {
  it('asks only the privacy area and shows each request with its business days', async () => {
    api.list.mockResolvedValue(list('privacy', [access(), deletion(), row({ caseId: 'report_L9', kind: 'report' })]))
    open()
    expect(api.list).toHaveBeenCalledWith('privacy')
    const table = await screen.findByRole('table')
    expect(within(table).getByText('Ver una copia de sus datos')).toBeDefined()
    expect(within(table).getByText('18 días hábiles')).toBeDefined()
    expect(within(table).getByText('Venció hace 1 día hábil')).toBeDefined()
    expect(within(table).getByText('Vencido')).toBeDefined()
    expect(within(table).queryByText(/L9/)).toBeNull()
    expect(screen.getByRole('tab', { name: 'Todos · 2' })).toBeDefined()
  })

  it('a row opens the request on its own page', async () => {
    api.list.mockResolvedValue(list('privacy', [access()]))
    open()
    const table = await screen.findByRole('table')
    expect(within(table).getByRole('link', { name: /Persona u1/ }).getAttribute('href')).toBe('/app/equipo-oqupa/datos/data.access_u1')
  })

  it('filters by kind, and there is no «oponerse» tab (the server has none)', async () => {
    api.list.mockResolvedValue(list('privacy', [access(), deletion()]))
    open()
    fireEvent.click(await screen.findByRole('tab', { name: 'Eliminación · 1' }))
    const table = screen.getByRole('table')
    expect(within(table).getByText('Eliminar su cuenta y sus datos')).toBeDefined()
    expect(within(table).queryByText('Ver una copia de sus datos')).toBeNull()
    expect(screen.queryByRole('tab', { name: /Oposición|Oponer/i })).toBeNull()
  })

  it('TOMAR takes the case and reloads the queue', async () => {
    api.list.mockResolvedValue(list('privacy', [access()]))
    api.take.mockResolvedValue({ status: 'taken', caseId: 'data.access_u1', version: 2 })
    open()
    const table = await screen.findByRole('table')
    fireEvent.click(within(table).getByRole('button', { name: /Tomar: Acceso/ }))
    expect(api.take).toHaveBeenCalledWith('data.access_u1')
    expect(await screen.findByText('Tomaste el caso.')).toBeDefined()
    expect(api.list).toHaveBeenCalledTimes(2)
  })

  it('an empty queue says so', async () => {
    api.list.mockResolvedValue(list('privacy', []))
    open()
    expect(await screen.findByText('Nada por revisar')).toBeDefined()
  })

  it('the server refuses someone without Privacidad: nothing is shown', async () => {
    who.email = 'renzo@test.oqupa'
    api.list.mockRejectedValue(new OpsError('permission-denied', 'No tienes acceso a esta página.'))
    open()
    expect(await screen.findByText('No tienes acceso a esta página')).toBeDefined()
    expect(screen.queryByRole('table')).toBeNull()
  })

  it('tools switched off says so', async () => {
    api.list.mockRejectedValue(new OpsError('failed-precondition', 'x'))
    open()
    expect(await screen.findByText(/aún no está disponible/i)).toBeDefined()
  })
})
