// @vitest-environment jsdom
// PUB-32 gate, «WhatsApp de asesores · salud» (concept M17): a disconnected
// number shows red; his own last reply in days; messages of 950; «Altas esta
// semana: 4 de 10»; someone without the WhatsApp area gets nothing.
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

const api = vi.hoisted(() => ({ list: vi.fn() }))
const who = vi.hoisted(() => ({ email: 'walter@test.oqupa' }))
vi.mock('../whatsapp/healthApi', () => ({ healthApi: api }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: () => ({ user: { email: who.email }, isLoading: false, isInitialized: true }) }))
vi.mock('@/app/features/access/people', async (orig) => (await import('./peopleMock')).peopleMock(orig as never))

import WhatsappHealthPage from '../pages/WhatsappHealthPage'
import { OpsError } from '../opsApi'

const row = (over = {}) => ({
  uid: 'u', name: 'Rosa Chunga', connected: true, daysSinceUse: 1, daysSinceOwnMessage: 1, atRisk: false,
  disconnected: null, messagesThisMonth: 640, cap: 950, paused: false, ...over,
})
const health = (rows: ReturnType<typeof row>[], summary = {}) => ({
  status: 'ok', truncated: false, month: '2026-12',
  summary: { connected: 2, total: 3, atRisk: 1, nearCap: 1, paused: 1, newThisWeek: 4, newLimit: 10, ...summary },
  rows,
})

function open() {
  return render(<MemoryRouter><WhatsappHealthPage /></MemoryRouter>)
}

beforeEach(() => {
  api.list.mockReset()
  who.email = 'walter@test.oqupa'
})

describe('WhatsApp de asesores · salud', () => {
  it('a disconnected number shows red; the others say when they last replied and their messages of 950', async () => {
    api.list.mockResolvedValue(health([
      row({ uid: 'j', name: 'Jorge Morales', connected: false, daysSinceUse: null, daysSinceOwnMessage: null, disconnected: { by: 'meta', inactivity: true, daysAgo: 2 }, messagesThisMonth: 0 }),
      row({ uid: 'l', name: 'Lucía Paredes', atRisk: true, daysSinceUse: 11, daysSinceOwnMessage: 11, messagesThisMonth: 918 }),
      row({ uid: 'p', name: 'Pedro Vílchez', daysSinceOwnMessage: 0, messagesThisMonth: 950, paused: true }),
    ]))
    open()
    const table = await screen.findByRole('table')
    const jorge = within(table).getByText('Jorge Morales').closest('tr')!
    const no = within(jorge).getByText('No').closest('[data-tone]')!
    expect(no.getAttribute('data-tone')).toBe('off')
    expect(no.className).toMatch(/bg-red-soft/)
    expect(no.className).toMatch(/text-error-strong/)
    expect(no.querySelector('.bg-error')).not.toBeNull()
    expect(no.className).not.toMatch(/red-\d{3}/)
    expect(within(jorge).getByText('Meta lo desconectó por falta de uso hace 2 días')).toBeDefined()

    const lucia = within(table).getByText('Lucía Paredes').closest('tr')!
    expect(within(lucia).getByText('Sí · por desconectarse')).toBeDefined()
    expect(within(lucia).getByText('Hace 11 días')).toBeDefined()
    expect(within(lucia).getByText('918 de 950').closest('[data-tone]')!.getAttribute('data-tone')).toBe('near')

    const pedro = within(table).getByText('Pedro Vílchez').closest('tr')!
    expect(within(pedro).getByText('Hoy')).toBeDefined()
    expect(within(pedro).getByText('En pausa hasta el 1 de enero')).toBeDefined()

    expect(screen.getByText('Altas esta semana: 4 de 10')).toBeDefined()
    expect(screen.getByText('2 de 3')).toBeDefined()
    expect(api.list).toHaveBeenCalledTimes(1)
  })

  it('no «Altas» line when the server does not send it', async () => {
    api.list.mockResolvedValue(health([row()], { newThisWeek: undefined, newLimit: undefined }))
    open()
    await screen.findByRole('table')
    expect(screen.queryByText(/Altas esta semana/)).toBeNull()
  })

  it('the server refuses someone without the WhatsApp area: no rows', async () => {
    who.email = 'sofi@test.oqupa'
    api.list.mockRejectedValue(new OpsError('permission-denied', 'No tienes acceso a esta página.'))
    open()
    expect(await screen.findByText('No tienes acceso a esta página')).toBeDefined()
    expect(screen.queryByRole('table')).toBeNull()
  })

  it('switched off: the tools are dark', async () => {
    api.list.mockRejectedValue(new OpsError('failed-precondition', 'x'))
    open()
    expect(await screen.findByText('Esta herramienta aún no está disponible')).toBeDefined()
  })

  it('the WhatsApp tab shows for the WhatsApp area, Registro does not', async () => {
    api.list.mockResolvedValue(health([row()]))
    open()
    await screen.findByRole('table')
    const nav = screen.getByRole('navigation', { name: 'Equipo Oqupa' })
    expect(within(nav).getByText('WhatsApp de asesores')).toBeDefined()
    expect(within(nav).queryByText('Registro')).toBeNull()
  })
})
