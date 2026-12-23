// @vitest-environment jsdom
// NEG-36 gate, «Para contactar» (concept F11): the Ventas area sees the three tabs; Nuevas have WhatsApp and the email
// button; Dejaron de pagar only WhatsApp; the one email per agency; someone without the area gets nothing.
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

const api = vi.hoisted(() => ({ list: vi.fn(), offer: vi.fn(), whatsapp: vi.fn() }))
const who = vi.hoisted(() => ({ email: 'ventas@test.oqupa' }))
vi.mock('../sales/salesApi', () => ({ salesApi: api }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: () => ({ user: { email: who.email }, isLoading: false, isInitialized: true }) }))
vi.mock('@/app/features/access/people', async (orig) => (await import('./peopleMock')).peopleMock(orig as never))

import ParaContactarPage from '../pages/ParaContactarPage'
import { OpsError } from '../opsApi'

const NOW = Date.parse('2026-12-22T15:00:00Z')
const DAY = 86_400_000
const row = (over = {}) => ({
  inmId: 'a', name: 'Sol del Norte', kind: 'inmobiliaria', listings: 42, reason: { code: 'created_page' }, sinceMs: NOW,
  tab: 'new', whatsapp: '51987654321', email: 'send', contactedVia: [], ...over,
})
const list = (rows: ReturnType<typeof row>[], over = {}) => ({
  status: 'ok', truncated: false, counts: { new: 3, lapsed: 1, contacted: 1 }, rows, offerOn: true, nowMs: NOW, ...over,
})
const ROWS = [
  row(),
  row({ inmId: 'b', name: 'Algarrobo', listings: 11, reason: { code: 'team', n: 2 }, sinceMs: NOW - DAY, whatsapp: null }),
  row({ inmId: 'c', name: 'Casa Piura', listings: 9, reason: { code: 'opened_checkout' }, sinceMs: NOW - 3 * DAY, email: 'resend' }),
  row({ inmId: 'g', name: 'Dejó de Pagar', tab: 'lapsed', reason: { code: 'plan_ended' }, email: 'none', sinceMs: NOW - 5 * DAY }),
  row({ inmId: 'f', name: 'Norte Hogar', tab: 'contacted', email: 'sent', contactedVia: ['whatsapp'], sinceMs: NOW - 4 * DAY }),
]

function open() {
  return render(<MemoryRouter><ParaContactarPage /></MemoryRouter>)
}

beforeEach(() => {
  api.list.mockReset(); api.offer.mockReset(); api.whatsapp.mockReset()
  api.whatsapp.mockResolvedValue({ status: 'ok' })
  who.email = 'ventas@test.oqupa'
})

describe('Para contactar', () => {
  it('Nuevas: who, why, since when, WhatsApp and the email button, as drawn', async () => {
    api.list.mockResolvedValue(list(ROWS))
    open()
    const table = await screen.findByRole('table')
    expect(screen.getByRole('tab', { name: 'Nuevas · 3' }).getAttribute('aria-selected')).toBe('true')
    expect(screen.getByRole('tab', { name: 'Dejaron de pagar · 1' })).toBeDefined()
    expect(screen.getByRole('tab', { name: 'Ya contactadas · 1' })).toBeDefined()
    const sol = within(table).getByText('Sol del Norte').closest('tr')!
    expect(within(sol).getByText('Inmobiliaria · 42 propiedades')).toBeDefined()
    expect(within(sol).getByText('Creó su página, no activó Negocio')).toBeDefined()
    expect(within(sol).getByText('hoy')).toBeDefined()
    const wa = within(sol).getByRole('link', { name: /WhatsApp/ })
    expect(wa.getAttribute('href')).toMatch(/^https:\/\/wa\.me\/51987654321\?text=/)
    expect(within(sol).getByRole('button', { name: /Enviar correo/ })).toBeDefined()
    const casa = within(table).getByText('Casa Piura').closest('tr')!
    expect(within(casa).getByText('Abrió la página de pago hace 3 días y no pagó')).toBeDefined()
    expect(within(casa).getByRole('button', { name: /Reenviar correo/ })).toBeDefined()
    const alg = within(table).getByText('Algarrobo').closest('tr')!
    expect(within(alg).getByText('2 asesores publican a su nombre')).toBeDefined()
    expect(within(alg).queryByRole('link', { name: /WhatsApp/ })).toBeNull()
    expect(within(table).queryByText('Dejó de Pagar')).toBeNull()
    expect(screen.getByText('El correo llega a quien creó la página.')).toBeDefined()
  })

  it('Dejaron de pagar offers WhatsApp only', async () => {
    api.list.mockResolvedValue(list(ROWS))
    open()
    await screen.findByRole('table')
    fireEvent.click(screen.getByRole('tab', { name: 'Dejaron de pagar · 1' }))
    const g = within(screen.getByRole('table')).getByText('Dejó de Pagar').closest('tr')!
    expect(within(g).getByRole('link', { name: /WhatsApp/ })).toBeDefined()
    expect(within(g).queryByRole('button')).toBeNull()
    expect(within(g).getByText('Su plan terminó')).toBeDefined()
  })

  it('Ya contactadas keeps the sent email as a quiet, pressed-out button', async () => {
    api.list.mockResolvedValue(list(ROWS))
    open()
    await screen.findByRole('table')
    fireEvent.click(screen.getByRole('tab', { name: 'Ya contactadas · 1' }))
    const f = within(screen.getByRole('table')).getByText('Norte Hogar').closest('tr')!
    expect(within(f).getByRole('button', { name: /Correo enviado/ }).getAttribute('aria-disabled')).toBe('true')
  })

  it('ENVIAR CORREO sends the one offer, says so, and reloads the list', async () => {
    api.list.mockResolvedValue(list(ROWS))
    api.offer.mockResolvedValue({ status: 'queued' })
    open()
    const table = await screen.findByRole('table')
    fireEvent.click(within(within(table).getByText('Sol del Norte').closest('tr')!).getByRole('button', { name: /Enviar correo/ }))
    await waitFor(() => expect(api.offer).toHaveBeenCalledWith('a'))
    expect(await screen.findByText('Enviamos el correo a Sol del Norte.')).toBeDefined()
    await waitFor(() => expect(api.list).toHaveBeenCalledTimes(2))
  })

  it('a second offer is refused by the server and the refusal is shown as sent', async () => {
    api.list.mockResolvedValue(list(ROWS))
    api.offer.mockRejectedValue(new OpsError('already-exists', 'Ya le enviamos la oferta a esta inmobiliaria. Solo se envía un correo por inmobiliaria.'))
    open()
    const table = await screen.findByRole('table')
    fireEvent.click(within(within(table).getByText('Sol del Norte').closest('tr')!).getByRole('button', { name: /Enviar correo/ }))
    expect(await screen.findByText(/Solo se envía un correo por inmobiliaria/)).toBeDefined()
  })

  it('WhatsApp tells the server the team wrote, then reloads', async () => {
    api.list.mockResolvedValue(list(ROWS))
    open()
    const table = await screen.findByRole('table')
    const link = within(within(table).getByText('Sol del Norte').closest('tr')!).getByRole('link', { name: /WhatsApp/ })
    link.addEventListener('click', (e) => e.preventDefault())
    fireEvent.click(link)
    await waitFor(() => expect(api.whatsapp).toHaveBeenCalledWith('a'))
    await waitFor(() => expect(api.list).toHaveBeenCalledTimes(2))
  })

  it('an empty tab says what will show up', async () => {
    api.list.mockResolvedValue(list([], { counts: { new: 0, lapsed: 0, contacted: 0 } }))
    open()
    expect(await screen.findByText('Nadie por contactar aquí')).toBeDefined()
  })

  it('the server refuses someone without the Ventas area: no rows', async () => {
    who.email = 'vale@test.oqupa'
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

  it('the Para contactar tab shows for the Ventas area', async () => {
    api.list.mockResolvedValue(list(ROWS))
    open()
    await screen.findByRole('table')
    const nav = screen.getByRole('navigation', { name: 'Equipo Oqupa' })
    expect(within(nav).getByText('Para contactar')).toBeDefined()
  })
})
