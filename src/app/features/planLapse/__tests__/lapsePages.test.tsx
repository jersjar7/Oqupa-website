// @vitest-environment jsdom
// NEG-32 — the pages of a plan that ended: Plan terminado (H2), Analítica sin el plan (H3), what an asesor sees (H6), and
// RENOVAR NEGOCIO, which exists only while the website sells Negocio.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, within, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

const st = vi.hoisted(() => ({
  billing: true,
  plan: 'paused' as 'paused' | 'negocio' | null | undefined,
  ctx: { kind: 'member', inmId: 'inm1', inmName: 'Sol del Norte', logoKey: null, role: 'asesor' } as Record<string, unknown>,
  list: { ok: true as boolean, plan: 'paused' as string | null, members: [] as Array<Record<string, unknown>> },
  readTeamList: vi.fn(),
}))
vi.mock('@/lib/capabilitySwitches', () => ({ useCapabilitySwitchState: () => st.billing, useCapabilitySwitch: () => st.billing }))
vi.mock('@/app/features/account/accountContext', () => ({ useAccountContext: () => ({ ctx: st.ctx, settled: true }) }))
vi.mock('@/app/components/shell/pageMetaContext', () => ({ useSetPageMeta: () => {} }))
vi.mock('@/app/features/negocioFree/components/ResumenParts', () => ({ IconBubble: ({ children }: { children: React.ReactNode }) => <span>{children}</span> }))
vi.mock('@/app/features/tuPagina/hooks/useTuPaginaAccess', () => ({ useTuPaginaAccess: () => ({ status: 'on' }) }))
vi.mock('@/app/features/negocio/services/negocioService', () => ({
  listCompanyListings: vi.fn(async () => ({ ok: true, truncated: false, listings: [{ id: 'a', status: 'active' }, { id: 'b', status: 'active' }, { id: 'c', status: 'paused' }] })),
}))
vi.mock('@/app/features/inmobiliaria/services/membershipService', () => ({
  readTeam: vi.fn(async () => ({ ok: true, team: { name: 'Sol del Norte', places: { plan: 'paused', seats: 5, used: 3, held: 0, free: 2 }, members: [
    { uid: 'a', name: 'A', role: 'admin', attends: true }, { uid: 'b', name: 'B', role: 'asesor', attends: true }, { uid: 'c', name: 'C', role: 'asesor', attends: true }, { uid: 'd', name: 'D', role: 'admin', attends: false },
  ] } })),
  readTeamList: (...a: unknown[]) => st.readTeamList(...a),
}))

import ResumenLapsedPage from '../ResumenLapsedPage'
import AnaliticaLapsedPage from '../AnaliticaLapsedPage'
import LapsedMemberBanner from '../LapsedMemberBanner'
import LapsedBanner from '../LapsedBanner'

const at = (el: React.ReactElement) => render(<MemoryRouter>{el}</MemoryRouter>)
beforeEach(() => {
  st.billing = true
  st.ctx = { kind: 'member', inmId: 'inm1', inmName: 'Sol del Norte', logoKey: null, role: 'asesor' }
  st.readTeamList = vi.fn(async () => ({ ok: st.list.ok, plan: st.list.plan, members: st.list.members }))
  st.list = { ok: true, plan: 'paused', members: [
    { name: 'Carla Zapata', role: 'admin', titular: true, attends: true }, { name: 'Luis', role: 'asesor', titular: false, attends: true },
  ] }
})
afterEach(cleanup)

describe('Plan terminado — Resumen (H2)', () => {
  it('the grey card says the plan ended, with RENOVAR NEGOCIO going to «Renueva tu plan»', async () => {
    at(<ResumenLapsedPage inmId="inm1" />)
    const banner = screen.getByTestId('lapsed-banner')
    expect(within(banner).getByText('Tu plan Negocio terminó')).toBeTruthy()
    expect(within(banner).getByText('Tus propiedades siguen publicadas. Renueva para recuperar las herramientas de tu equipo.')).toBeTruthy()
    expect(within(banner).getByRole('link', { name: 'Renovar Negocio' }).getAttribute('href')).toBe('/negocio/activar')
  })
  it('four cards: Propiedades with its count, Oportunidades 1 al mes por asesor, Tu enlace y QR, and Equipo locked', async () => {
    at(<ResumenLapsedPage inmId="inm1" />)
    expect(await screen.findByText('2 activas · cada una con sus números')).toBeTruthy()
    expect(screen.getByText('1 al mes por asesor')).toBeTruthy()
    expect(screen.getByText('Tu enlace y QR')).toBeTruthy()
    const team = await screen.findByText('3 asesores')
    expect(team.closest('[data-locked]')).not.toBeNull()
    expect(screen.getByRole('link', { name: /Propiedades/ }).getAttribute('href')).toBe('/app/listings')
  })
  it('no RENOVAR button while the website does not sell Negocio', () => {
    st.billing = false
    at(<ResumenLapsedPage inmId="inm1" />)
    expect(screen.queryByRole('link', { name: 'Renovar Negocio' })).toBeNull()
  })
})

describe('Analítica sin el plan (H3)', () => {
  it('each property still shows its numbers; the rest waits with the plan; VER PLAN renews', () => {
    at(<AnaliticaLapsedPage inmName="Sol del Norte" />)
    expect(screen.getByText('Sigue funcionando')).toBeTruthy()
    expect(screen.getByText('Cada propiedad sigue mostrando sus números.')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Ir a propiedades' }).getAttribute('href')).toBe('/app/listings')
    expect(screen.getByText('En pausa sin el plan Negocio')).toBeTruthy()
    for (const t of ['De qué distritos miran y el mapa de calor', 'A qué hora la abren', 'Comparar propiedades y la vista del equipo', 'El informe semanal y las descargas']) expect(screen.getByText(t)).toBeTruthy()
    expect(screen.getByText('Renueva y recupera todo tu historial.')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Ver plan' }).getAttribute('href')).toBe('/negocio/activar')
  })
  it('never says how long the history is kept (that lives in the terms)', () => {
    at(<AnaliticaLapsedPage inmName="Sol del Norte" />)
    expect(document.body.textContent).not.toMatch(/12 meses|365/)
  })
})

describe('Un asesor cuando el plan termina (H6)', () => {
  it('says la asistente stopped first, that messages keep coming to WhatsApp, and who administers the plan', async () => {
    at(<LapsedMemberBanner />)
    const b = await screen.findByTestId('lapse-member')
    expect(within(b).getByText('Sol del Norte ya no tiene Oqupa Negocio')).toBeTruthy()
    const line = b.textContent ?? ''
    expect(line).toContain('Tu asistente dejó de responder; los mensajes siguen llegando a tu WhatsApp.')
    expect(line.indexOf('asistente dejó de responder')).toBeLessThan(line.indexOf('Oportunidades'))
    expect(line).toContain('Tus Oportunidades vuelven a 1 al mes.')
    expect(line).toContain('Tus propiedades, tu perfil y tus visitas siguen igual.')
    expect(line).toContain('Carla Zapata administra el plan.')
  })
  it('shows nothing while the plan is alive, unknown, or the read fails', async () => {
    for (const plan of ['negocio', 'gratis', null]) {
      cleanup()
      st.list.plan = plan
      at(<LapsedMemberBanner />)
      await waitFor(() => expect(st.readTeamList).toHaveBeenCalled())
      expect(screen.queryByTestId('lapse-member')).toBeNull()
    }
    cleanup()
    st.list.ok = false
    at(<LapsedMemberBanner />)
    await waitFor(() => expect(st.readTeamList).toHaveBeenCalled())
    expect(screen.queryByTestId('lapse-member')).toBeNull()
  })
  it('is for an asesor only, and only while Negocio is on sale', async () => {
    st.ctx = { ...st.ctx, role: 'admin' }
    at(<LapsedMemberBanner />)
    cleanup()
    st.ctx = { ...st.ctx, role: 'asesor' }
    st.billing = false
    at(<LapsedMemberBanner />)
    expect(st.readTeamList).not.toHaveBeenCalled()
    expect(screen.queryByTestId('lapse-member')).toBeNull()
  })
  it('without a named administrator the sentence stops at what stays the same', async () => {
    st.list.members = [{ name: 'Luis', role: 'asesor', titular: false, attends: true }]
    at(<LapsedMemberBanner />)
    const b = await screen.findByTestId('lapse-member')
    expect(b.textContent).not.toContain('administra el plan')
  })
})

describe('the shared banner', () => {
  it('carries the title, the line and RENOVAR NEGOCIO', () => {
    at(<LapsedBanner title="T" line="L" />)
    expect(screen.getByText('T')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Renovar Negocio' })).toBeTruthy()
  })
})
