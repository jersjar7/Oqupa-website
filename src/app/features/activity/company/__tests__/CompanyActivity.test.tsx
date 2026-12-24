// @vitest-environment jsdom
// ACT-CO — Z50 (a member's own edits) and Z51 (the administradora's team view).
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, within } from '@testing-library/react'
import type { CompanyEvent } from '../companyEvents'

const h = vi.hoisted(() => ({
  own: { data: undefined as unknown, isLoading: false, error: null as unknown, refetch: vi.fn() },
  team: { data: undefined as unknown, isLoading: false, error: null as unknown, refetch: vi.fn() },
  teamEnabled: [] as boolean[],
  people: { data: undefined as unknown },
  adminName: { data: 'Carla' as string | null },
  me: null as null | { name: string },
}))
vi.mock('../useCompanyActivity', () => ({
  useOwnCompanyActivity: () => h.own,
  useTeamCompanyActivity: (_i: string, enabled: boolean) => { h.teamEnabled.push(enabled); return h.team },
  useTeamPeople: () => h.people,
  useAdminName: () => h.adminName,
}))
vi.mock('@/stores/authStore', () => ({ useAuthStore: (sel: (s: unknown) => unknown) => sel({ user: h.me }) }))
vi.mock('../../hooks/useMyActivity', () => ({
  useListingNames: () => ({ L1: { label: 'Casa en Los Ejidos', found: true } }),
}))

import CompanyActivity from '../CompanyActivity'

const at = (iso: string) => new Date(iso)
const ev = (id: string, over: Partial<CompanyEvent> = {}): CompanyEvent => ({
  id, at: at('2026-12-09T16:20:00Z'), inmId: 'inmA', actorUid: 'jorge', ai: null, listingId: 'L1',
  kinds: ['price'], photosAdded: 0, photosRemoved: 0,
  priceBefore: { amount: 350000, currency: 'PEN' }, priceAfter: { amount: 340000, currency: 'PEN' }, ...over,
})

beforeEach(() => {
  h.own.data = [ev('a'), ev('b', { kinds: ['photos'], photosAdded: 3, at: at('2026-12-09T15:48:00Z') })]
  h.own.isLoading = false; h.own.error = null
  h.team.data = [
    ev('t1', { actorUid: 'jorge' }),
    ev('t2', { actorUid: 'diego', kinds: ['description'], at: at('2026-12-09T14:00:00Z') }),
  ]
  h.team.isLoading = false; h.team.error = null
  h.people.data = { jorge: { name: 'Jorge Morales', photoKey: null }, diego: { name: 'Diego Ramírez', photoKey: null } }
  h.adminName.data = 'Carla'
  h.teamEnabled = []
})

describe('Z50 — an asesor', () => {
  const view = () => render(<CompanyActivity inmId="inmA" inmName="Sol del Norte" role="asesor" uid="jorge" />)
  it('sees her own changes in the drawn words, with the note about Carla', () => {
    view()
    expect(screen.getByText('Hecho por ti y por tu IA')).toBeTruthy()
    expect(screen.getByText('Cambiaste el precio de una casa')).toBeTruthy()
    expect(screen.getByText('Agregaste 3 fotos a una casa')).toBeTruthy()
    expect(screen.getAllByText(/Casa en Los Ejidos · Sol del Norte · S\/\s350,000 → S\/\s340,000/).length).toBe(1)
    expect(screen.getByText(/aquí ves solo tus cambios\. Carla, la administradora, ve los de todo el equipo/)).toBeTruthy()
    expect(screen.getByRole('region', { name: /9 de diciembre/ })).toBeTruthy()
  })
  it("never asks for the team's rows and has no switch to them", () => {
    view()
    expect(h.teamEnabled.every((e) => e === false)).toBe(true)
    expect(screen.queryByRole('radio', { name: 'Mi actividad' })).toBeNull()
    expect(screen.queryByText('Hecho en Sol del Norte')).toBeNull()
  })
  it('has no Deshacer (the server cannot undo a company edit yet)', () => {
    view()
    expect(screen.queryByText('Deshacer')).toBeNull()
  })
  it('says so when there is nothing, and when it cannot load', () => {
    h.own.data = []
    const { unmount } = view()
    expect(screen.getByText('Aún no hay actividad')).toBeTruthy()
    unmount()
    h.own.error = { code: 'unavailable' }
    view()
    expect(screen.getByText('No pudimos cargar tu actividad')).toBeTruthy()
  })
})

// The names also sit in the Persona menu: look inside the list only.
const list = () => within(screen.getByRole('region', { name: /9 de diciembre/ }))

describe('Z51 — the administradora', () => {
  const view = () => render(<CompanyActivity inmId="inmA" inmName="Sol del Norte" role="admin" uid="carla" />)
  it("opens on the team's changes, each with who made it", () => {
    view()
    expect(screen.getByText('Hecho en Sol del Norte')).toBeTruthy()
    expect(screen.getByText('Cambió el precio de una casa')).toBeTruthy()
    expect(screen.getByText('Cambió la descripción de una casa')).toBeTruthy()
    expect(list().getByText('Jorge Morales')).toBeTruthy()
    expect(list().getByText('Diego Ramírez')).toBeTruthy()
    expect(screen.getByText(/No ves la actividad personal de nadie/)).toBeTruthy()
    // The company's name is not repeated on every row of its own view.
    expect(screen.getAllByText(/^Casa en Los Ejidos · S\/\s350,000 → S\/\s340,000$/).length).toBeGreaterThan(0)
  })
  it('«Mi actividad» shows her own changes in the first person', () => {
    view()
    fireEvent.click(screen.getByRole('radio', { name: 'Mi actividad' }))
    expect(screen.getByText('Hecho por ti y por tu IA')).toBeTruthy()
    expect(screen.getByText('Cambiaste el precio de una casa')).toBeTruthy()
    expect(screen.getByRole('region', { name: /9 de diciembre/ }).textContent).not.toContain('Jorge Morales')
  })
  it('filters the team by person', () => {
    view()
    fireEvent.change(screen.getByRole('combobox', { name: 'Persona' }), { target: { value: 'diego' } })
    expect(screen.queryByRole('region', { name: /9 de diciembre/ })!.textContent).not.toContain('Jorge Morales')
    expect(list().getByText('Diego Ramírez')).toBeTruthy()
  })
  it('«Rechazadas» is empty: refused rows are the person\'s own', () => {
    view()
    fireEvent.click(screen.getByRole('button', { name: 'Rechazadas' }))
    expect(screen.getByText('Aún no hay actividad')).toBeTruthy()
  })
  it('a person who left the team is a nameless asesor, never an id', () => {
    h.team.data = [ev('t9', { actorUid: 'gone-uid' })]
    view()
    expect(list().getByText('Un asesor')).toBeTruthy()
    expect(document.body.textContent).not.toContain('gone-uid')
  })
  it("an admin's own edit shows her name, even when the team list lacks her (QA 2026-12-23)", () => {
    h.me = { name: 'Carla Quispe' }
    h.team.data = [ev('t8', { actorUid: 'carla' })]
    view()
    expect(list().getByText('Carla Quispe')).toBeTruthy()
    expect(list().queryByText('Un asesor')).toBeNull()
    h.me = null
  })
  it('period filter keeps the time of day in Lima', () => {
    view()
    const row = screen.getByText('Cambió el precio de una casa').closest('li')!
    expect(within(row).getByText('11:20')).toBeTruthy()
  })
})
