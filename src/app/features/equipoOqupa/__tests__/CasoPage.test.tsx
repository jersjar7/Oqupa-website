// @vitest-environment jsdom
// PUB-28 gate: opening another area's case by its address sends no data and
// is logged — the page always asks the server (which logs), even when the
// person holds no area. Plus held, take-over, two at once and release.
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom'
import { list, row } from './fixtures'

const api = vi.hoisted(() => ({ list: vi.fn(), take: vi.fn(), release: vi.fn() }))
const who = vi.hoisted(() => ({ email: 'vale@test.oqupa' }))
vi.mock('../opsApi', async (orig) => ({ ...(await orig<typeof import('../opsApi')>()), opsApi: api }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: () => ({ user: { email: who.email }, isLoading: false, isInitialized: true }) }))
vi.mock('@/app/features/access/people', async (orig) => (await import('./peopleMock')).peopleMock(orig as never))

import CasoPage from '../pages/CasoPage'
import { OpsError } from '../opsApi'

function open(caseId: string) {
  return render(
    <MemoryRouter initialEntries={[`/app/equipo-oqupa/caso/${encodeURIComponent(caseId)}`]}>
      <Routes>
        <Route path="/app/equipo-oqupa/caso/:caseId" element={<CasoPage />} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  for (const f of Object.values(api)) f.mockReset()
  who.email = 'vale@test.oqupa'
})

describe('a case by its address', () => {
  it('another area’s case: the server is asked (and logs), the page shows no access and nothing of the case', async () => {
    who.email = 'nadie@test.oqupa' // on the team, no queue area
    api.list.mockRejectedValue(new OpsError('permission-denied', 'No tienes acceso a esta área.'))
    open('libro.hoja_000000004-2026')
    expect(await screen.findByText('No tienes acceso a esta página')).toBeDefined()
    expect(api.list).toHaveBeenCalledWith('reclamos', 'libro.hoja_000000004-2026')
    expect(screen.queryByText(/000000004-2026/)).toBeNull()
    expect(screen.queryByRole('button', { name: /Tomar/ })).toBeNull()
  })

  it('an address naming no queue still asks the server, which refuses and logs', async () => {
    api.list.mockRejectedValue(new OpsError('invalid-argument', 'Pedido no válido.'))
    open('sales_x')
    expect(await screen.findByText('No tienes acceso a esta página')).toBeDefined()
    expect(api.list).toHaveBeenCalledWith('unknown', 'sales_x')
  })

  it('a closed or missing case says so', async () => {
    api.list.mockResolvedValue(list('moderation', []))
    open('report_gone')
    expect(await screen.findByText('Este caso ya no está abierto: se cerró o no existe.')).toBeDefined()
  })

  it('nobody holds it: TOMAR', async () => {
    const r = row({ caseId: 'report_free', subject: { type: 'listing', id: 'free' } })
    api.list.mockResolvedValue(list('moderation', [r]))
    api.take.mockResolvedValue({ status: 'taken', caseId: 'report_free', version: 2 })
    open('report_free')
    expect(await screen.findByText('Publicación free')).toBeDefined()
    fireEvent.click(screen.getByRole('button', { name: 'Tomar' }))
    expect(api.take).toHaveBeenCalledWith('report_free', {})
  })

  it('someone else holds it: read-only, and TOMARLO takes it over on the version shown', async () => {
    const r = row({ caseId: 'report_h', holder: { email: 'renzo@test.oqupa', mine: false }, version: 4 })
    api.list.mockResolvedValue(list('moderation', [r]))
    api.take.mockResolvedValue({ status: 'taken', caseId: 'report_h', version: 5, from: 'renzo@test.oqupa' })
    open('report_h')
    expect(await screen.findByText('Renzo Aguilar tiene este caso.')).toBeDefined()
    expect(screen.queryByRole('button', { name: 'Tomar' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Tomarlo' }))
    expect(api.take).toHaveBeenCalledWith('report_h', { takeOver: true, version: 4 })
    expect(await screen.findByText('Tomaste el caso de Renzo Aguilar.')).toBeDefined()
  })

  it('two taking over at once: the second sees who was first, nothing done twice', async () => {
    const r = row({ caseId: 'report_s', holder: { email: 'renzo@test.oqupa', mine: false }, version: 4 })
    api.list.mockResolvedValue(list('moderation', [r]))
    api.take.mockResolvedValue({ status: 'stale', caseId: 'report_s', holder: 'renzo@test.oqupa', version: 5 })
    open('report_s')
    fireEvent.click(await screen.findByRole('button', { name: 'Tomarlo' }))
    expect(await screen.findByText('Renzo Aguilar lo tomó hace un momento.')).toBeDefined()
    expect(screen.getByText('No hay problema: nada se hizo dos veces.')).toBeDefined()
  })

  it('mine: Devolver gives it back to the queue', async () => {
    const r = row({ caseId: 'report_m', holder: { email: 'vale@test.oqupa', mine: true } })
    api.list.mockResolvedValue(list('moderation', [r]))
    api.release.mockResolvedValue({ status: 'released', caseId: 'report_m', version: 3 })
    open('report_m')
    expect(await screen.findByText('Lo tienes tú.')).toBeDefined()
    fireEvent.click(screen.getByRole('button', { name: 'Devolver' }))
    expect(api.release).toHaveBeenCalledWith('report_m')
    expect(await screen.findByText('Devolviste el caso a la cola.')).toBeDefined()
  })

  it('a Hoja held by me links to its decision screen', async () => {
    const r = row({ caseId: 'libro.hoja_000000004-2026', kind: 'libro.hoja', subject: { type: 'hoja', id: '000000004-2026' }, holder: { email: 'vale@test.oqupa', mine: true } })
    api.list.mockResolvedValue(list('reclamos', [r]))
    open('libro.hoja_000000004-2026')
    const link = await screen.findByRole('link', { name: 'Abrir para decidir' })
    expect(link.getAttribute('href')).toBe('/app/reclamos/000000004-2026')
  })

  it('an answer for an earlier address never shows under a new one', async () => {
    let resolveA: (v: unknown) => void = () => {}
    api.list.mockImplementationOnce(() => new Promise((res) => { resolveA = res }))
    api.list.mockResolvedValueOnce(list('moderation', [row({ caseId: 'report_B', subject: { type: 'listing', id: 'B' } })]))
    function GoToB() {
      const navigate = useNavigate()
      return <button type="button" onClick={() => navigate('/app/equipo-oqupa/caso/report_B')}>ir a B</button>
    }
    render(
      <MemoryRouter initialEntries={['/app/equipo-oqupa/caso/report_A']}>
        <GoToB />
        <Routes><Route path="/app/equipo-oqupa/caso/:caseId" element={<CasoPage />} /></Routes>
      </MemoryRouter>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'ir a B' }))
    expect(await screen.findByText('Publicación B')).toBeDefined()
    resolveA(list('moderation', [row({ caseId: 'report_A', subject: { type: 'listing', id: 'A' } })]))
    await new Promise((r) => setTimeout(r, 0))
    expect(screen.queryByText('Publicación A')).toBeNull()
    expect(screen.getByText('Publicación B')).toBeDefined()
  })

  it('an expired sign-in asks to sign in again, not to retry', async () => {
    api.list.mockRejectedValue(new OpsError('unauthenticated', 'Inicia sesión otra vez.'))
    open('report_x')
    expect(await screen.findByText('Inicia sesión otra vez')).toBeDefined()
    expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull()
  })

  it('Didit not deleting (red) and a bounced e-mail (yellow, with the name) show on the case', async () => {
    const r = row({ caseId: 'report_a', diditNotDeleted: true, bounced: { name: 'Raúl Timaná' } })
    api.list.mockResolvedValue(list('moderation', [r]))
    open('report_a')
    expect(await screen.findByText('Didit no confirmó el borrado.')).toBeDefined()
    expect(screen.getByText('El correo a Raúl Timaná rebotó.')).toBeDefined()
  })
})
