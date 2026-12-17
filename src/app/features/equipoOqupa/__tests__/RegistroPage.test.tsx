// @vitest-environment jsdom
// PUB-32 gate, the Registro (concept M19): a team decision appears; only
// Supervisión can export it (the button follows people.ts, the server is the
// lock); the export downloads the server's CSV as it came.
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, fireEvent, within, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

const api = vi.hoisted(() => ({ list: vi.fn(), exportCsv: vi.fn() }))
const dl = vi.hoisted(() => ({ downloadCsv: vi.fn() }))
const who = vi.hoisted(() => ({ email: 'sofi@test.oqupa' }))
vi.mock('../registro/registroApi', async (orig) => ({ ...(await orig<typeof import('../registro/registroApi')>()), registroApi: api, downloadCsv: dl.downloadCsv }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: () => ({ user: { email: who.email }, isLoading: false, isInitialized: true }) }))
vi.mock('@/app/features/access/people', async (orig) => (await import('./peopleMock')).peopleMock(orig as never))

import RegistroPage from '../pages/RegistroPage'
import { OpsError } from '../opsApi'

const entry = (over = {}) => ({
  id: 'e1', at: Date.parse('2026-12-15T10:44:00-05:00'), by: 'vero@test.oqupa', area: 'verification', kind: 'ruc.check',
  caseId: 'ruc.check_inm1', subject: { type: 'inmobiliaria', id: 'inm1' }, decision: 'approved', details: { basis: 'consulta_ruc' }, ...over,
})
const list = (rows: ReturnType<typeof entry>[], truncated = false) => ({ status: 'ok', from: '2026-12-02', to: '2026-12-15', truncated, rows })

function open() {
  return render(<MemoryRouter><RegistroPage /></MemoryRouter>)
}

beforeEach(() => {
  api.list.mockReset()
  api.exportCsv.mockReset()
  dl.downloadCsv.mockReset()
  who.email = 'sofi@test.oqupa'
})

describe('Registro', () => {
  it('a team decision appears: who (by name), what, about which case', async () => {
    api.list.mockResolvedValue(list([
      entry(),
      entry({ id: 'e2', by: 'vale@test.oqupa', area: 'reclamos', kind: 'libro.hoja', caseId: 'libro.hoja_000000004-2026', subject: { type: 'hoja', id: '000000004-2026' }, decision: 'refunded', details: { amount: 499, currency: 'usd' } }),
    ]))
    open()
    const table = await screen.findByRole('table')
    const first = within(table).getByText('Aprobó el RUC').closest('tr')!
    expect(within(first).getByText('Verónica Ruiz')).toBeDefined()
    expect(within(first).getByText('Verificar RUC · Inmobiliaria inm1')).toBeDefined()
    expect(within(first).getByText('15 dic, 10:44')).toBeDefined()
    expect(within(table).getByText('Reembolsó US$ 4.99')).toBeDefined()
    // The period asked for is the last 14 Lima days, today included.
    const [from, to] = api.list.mock.calls[0]!
    expect(typeof from).toBe('string')
    expect((Date.parse(to) - Date.parse(from)) / 86400000).toBe(13)
    // No email on screen: the name from the one access list.
    expect(screen.queryByText(/@test\.oqupa/)).toBeNull()
  })

  it('Supervisión exports the period: the server\'s CSV, saved as it came', async () => {
    api.list.mockResolvedValue(list([entry()]))
    api.exportCsv.mockResolvedValue({ status: 'ok', count: 1, filename: 'registro-equipo-2026-12-02-a-2026-12-15.csv', csv: '﻿"fecha_lima"\r\n' })
    open()
    await screen.findByRole('table')
    fireEvent.click(screen.getByRole('button', { name: /Exportar/ }))
    await waitFor(() => expect(dl.downloadCsv).toHaveBeenCalledWith('registro-equipo-2026-12-02-a-2026-12-15.csv', '﻿"fecha_lima"\r\n'))
    expect(api.exportCsv).toHaveBeenCalledWith(api.list.mock.calls[0]![0], api.list.mock.calls[0]![1])
    expect(await screen.findByText('Exportamos 1 decisión.')).toBeDefined()
  })

  it('a period past 5,000 decisions: the server refuses the export whole, nothing saved', async () => {
    api.list.mockResolvedValue(list([entry()], true))
    api.exportCsv.mockResolvedValue({ status: 'refused', refusal: { code: 'too_many', message: 'Ese periodo tiene más de 5000 decisiones. Elige uno más corto.' } })
    open()
    await screen.findByRole('table')
    expect(screen.getByText('Se muestran las 200 más recientes. Exporta el periodo para verlas todas.')).toBeDefined()
    fireEvent.click(screen.getByRole('button', { name: /Exportar/ }))
    expect(await screen.findByText('Ese periodo tiene más de 5000 decisiones. Elige uno más corto.')).toBeDefined()
    expect(dl.downloadCsv).not.toHaveBeenCalled()
  })

  it('someone without Supervisión: the server sends nothing, and there is no export button', async () => {
    who.email = 'walter@test.oqupa'
    api.list.mockRejectedValue(new OpsError('permission-denied', 'No tienes acceso a esta página.'))
    open()
    expect(await screen.findByText('No tienes acceso a esta página')).toBeDefined()
    expect(screen.queryByRole('button', { name: /Exportar/ })).toBeNull()
    expect(api.exportCsv).not.toHaveBeenCalled()
  })

  it('an export the server refuses says so in Spanish, nothing saved', async () => {
    api.list.mockResolvedValue(list([entry()]))
    api.exportCsv.mockRejectedValue(new OpsError('permission-denied', 'No tienes acceso a esta página.'))
    open()
    await screen.findByRole('table')
    fireEvent.click(screen.getByRole('button', { name: /Exportar/ }))
    expect(await screen.findByText('No tienes acceso a esta página.')).toBeDefined()
    expect(dl.downloadCsv).not.toHaveBeenCalled()
  })

  it('an empty period', async () => {
    api.list.mockResolvedValue(list([]))
    open()
    expect(await screen.findByText('Ninguna decisión en este periodo')).toBeDefined()
  })

  it('the Registro and Accesos tabs show for Supervisión; WhatsApp does not', async () => {
    api.list.mockResolvedValue(list([entry()]))
    open()
    await screen.findByRole('table')
    const nav = screen.getByRole('navigation', { name: 'Equipo Oqupa' })
    expect(within(nav).getByText('Registro')).toBeDefined()
    expect(within(nav).getByText('Accesos')).toBeDefined()
    expect(within(nav).queryByText('WhatsApp de asesores')).toBeNull()
  })
})

describe('safeFilename', () => {
  it('keeps the server\'s name to safe characters', async () => {
    const { safeFilename } = await vi.importActual<typeof import('../registro/registroApi')>('../registro/registroApi')
    expect(safeFilename('registro-equipo-2026-12-02-a-2026-12-15.csv')).toBe('registro-equipo-2026-12-02-a-2026-12-15.csv')
    expect(safeFilename('../../x".csv')).toBe('....x.csv')
    expect(safeFilename(undefined)).toBe('registro-equipo.csv')
  })
})
