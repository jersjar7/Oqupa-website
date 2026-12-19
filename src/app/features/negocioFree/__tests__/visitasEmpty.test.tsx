// @vitest-environment jsdom
// PRO-14 (F50 w-visitas-empty) — Visitas with none yet: «Aún no tienes
// visitas», what will appear here, and his visiting hours at hand. Only while
// `webNegocioFree` is on, only on this week, and only when two weeks ahead are
// empty too; a failed look ahead keeps the week as before.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

const state = vi.hoisted(() => ({ switches: { leads: true } as Record<string, boolean> }))
const svc = vi.hoisted(() => ({ listContacts: vi.fn(), getAgenda: vi.fn() }))
vi.mock('@/lib/capabilitySwitches', () => ({ useCapabilitySwitchState: (name: string) => state.switches[name] === true, useCapabilitySwitch: (name: string) => state.switches[name] === true }))
vi.mock('@/app/components/shell/pageMetaContext', () => ({ useSetPageMeta: () => {} }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: (sel: (s: unknown) => unknown) => sel({ firebaseUser: { uid: 'me' } }) }))
vi.mock('@/hooks/useMediaQuery', () => ({ useIsDesktop: () => true, useMediaQuery: () => true }))
vi.mock('@/app/features/contactos/contactosService', () => ({ listContacts: (...a: unknown[]) => svc.listContacts(...a) }))
vi.mock('@/app/features/visitas/visitasService', async (orig) => ({
  ...(await orig<typeof import('@/app/features/visitas/visitasService')>()),
  getAgenda: (...a: unknown[]) => svc.getAgenda(...a),
}))

import VisitasPage from '@/app/features/contactos/pages/VisitasPage'

// Thursday 17 December 2026, 10:00 Lima: this week is Monday 14 – Sunday 20.
const NOW = new Date('2026-12-17T15:00:00Z')
const six = { from: '09:00', to: '18:00' }
const hours = { weekly: { mon: [six], tue: [six], wed: [six], thu: [six], fri: [six], sat: [six], sun: [] }, slotMinutes: 30, bufferMinutes: 0, version: 1 }
const empty = (h: unknown = hours) => ({ ok: true, agenda: { hours: h, visits: [], remindersOn: false, truncated: false } })
const oneVisit = {
  visitId: 'v1', version: 1, accountKey: 'me', listingId: 'l1', leadId: null, start: '2026-12-29T15:00:00.000Z', end: '2026-12-29T15:30:00.000Z',
  local: '2026-12-29 10:00', buyerName: 'Rosa', bookedVia: 'asesor', bookedAt: null, reminderAt: null, reminderSentAt: null, handover: null,
  listing: { title: 'Casa', photo: null, active: true, district: null, operationType: null, price: null, currency: null, propertyType: null, bedrooms: null, areaM2: null },
}

const renderPage = () => render(
  <MemoryRouter initialEntries={['/app/visitas']}>
    <Routes><Route path="/app/visitas" element={<VisitasPage />} /></Routes>
  </MemoryRouter>,
)

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
  state.switches = { leads: true, webNegocioFree: true }
  svc.listContacts.mockReset().mockResolvedValue({ ok: true, contacts: [], visitsOn: true })
  svc.getAgenda.mockReset().mockResolvedValue(empty())
})
afterEach(() => vi.useRealTimers())

describe('Visitas with none yet', () => {
  it('this week and two weeks ahead empty: the drawn card with his hours', async () => {
    renderPage()
    expect(await screen.findByRole('heading', { name: 'Aún no tienes visitas' })).toBeTruthy()
    expect(screen.getByText('Cuando agendes una visita, aparece aquí con su día y su hora.')).toBeTruthy()
    const hoursLink = screen.getByRole('link', { name: /Horario de visitas/ })
    expect(hoursLink.getAttribute('href')).toBe('/app/visitas/horario')
    expect(screen.getByText('Lun a sáb · 9:00 a 18:00')).toBeTruthy()
    expect(svc.getAgenda).toHaveBeenCalledWith('me', '2026-12-14')
    expect(svc.getAgenda).toHaveBeenCalledWith('me', '2026-12-17', 14)
    // The empty week grid is not drawn under it; Contactos stays below.
    expect(screen.queryByText(/Esta semana/)).toBeNull()
    expect(screen.getByRole('heading', { name: 'Contactos' })).toBeTruthy()
  })

  it('no hours yet: the card says so', async () => {
    svc.getAgenda.mockResolvedValue(empty(null))
    renderPage()
    expect(await screen.findByText('Aún no tienes horario de visitas.')).toBeTruthy()
  })

  it('a visit later on: the week as before', async () => {
    svc.getAgenda.mockImplementation((_u: string, _f: string, days?: number) => Promise.resolve(days === 14 ? { ...empty(), agenda: { ...empty().agenda, visits: [oneVisit] } } : empty()))
    renderPage()
    expect(await screen.findByText('Esta semana · Sin visitas')).toBeTruthy()
    await waitFor(() => expect(svc.getAgenda).toHaveBeenCalledTimes(2))
    expect(screen.queryByText('Aún no tienes visitas')).toBeNull()
  })

  it('the look ahead fails: the week as before', async () => {
    svc.getAgenda.mockImplementation((_u: string, _f: string, days?: number) => Promise.resolve(days === 14 ? { ok: false, code: 'error', message: 'x' } : empty()))
    renderPage()
    expect(await screen.findByText('Esta semana · Sin visitas')).toBeTruthy()
    await waitFor(() => expect(svc.getAgenda).toHaveBeenCalledTimes(2))
    expect(screen.queryByText('Aún no tienes visitas')).toBeNull()
  })

  it('the look ahead throws: the week as before, never stuck', async () => {
    svc.getAgenda.mockImplementation((_u: string, _f: string, days?: number) => (days === 14 ? Promise.reject(new Error('net')) : Promise.resolve(empty())))
    renderPage()
    expect(await screen.findByText('Esta semana · Sin visitas')).toBeTruthy()
  })

  it('a return to the window reads the week again, not the two weeks ahead', async () => {
    renderPage()
    await screen.findByRole('heading', { name: 'Aún no tienes visitas' })
    const ahead = () => svc.getAgenda.mock.calls.filter((c) => c[2] === 14).length
    expect(ahead()).toBe(1)
    await act(async () => { window.dispatchEvent(new Event('focus')) })
    await act(async () => { window.dispatchEvent(new Event('focus')) })
    await waitFor(() => expect(svc.getAgenda.mock.calls.filter((c) => c[2] === undefined).length).toBeGreaterThanOrEqual(2))
    expect(ahead()).toBe(1)
    expect(screen.getByRole('heading', { name: 'Aún no tienes visitas' })).toBeTruthy()
  })

  it('switch off (production): the week as before, and no extra read', async () => {
    state.switches = { leads: true }
    renderPage()
    expect(await screen.findByText('Esta semana · Sin visitas')).toBeTruthy()
    expect(svc.getAgenda).toHaveBeenCalledTimes(1)
    expect(screen.queryByText('Aún no tienes visitas')).toBeNull()
  })
})
