// @vitest-environment jsdom
// PUB-36, one personal-data request (Privacidad): the three kinds with their
// decisions, each saying what she receives first; only the holder decides;
// the delete path's own refusals are shown as sent; a case about the
// teammate herself is said first; no «oponerse», no defect notice.
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, fireEvent, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import type { DataCase } from '../datos/datosApi'

const ops = vi.hoisted(() => ({ list: vi.fn(), take: vi.fn(), release: vi.fn() }))
const datos = vi.hoisted(() => ({ get: vi.fn(), decide: vi.fn() }))
const who = vi.hoisted(() => ({ email: 'vale@test.oqupa' }))
vi.mock('../opsApi', async (orig) => ({ ...(await orig<typeof import('../opsApi')>()), opsApi: ops }))
vi.mock('../datos/datosApi', () => ({ datosApi: datos }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: () => ({ user: { email: who.email }, isLoading: false, isInitialized: true }) }))
vi.mock('@/app/features/access/people', async (orig) => (await import('./peopleMock')).peopleMock(orig as never))

import DatosCasePage from '../pages/DatosCasePage'
import { OpsError } from '../opsApi'

function dataCase(over: Partial<DataCase> = {}): DataCase {
  return {
    caseId: 'data.access_uAna', type: 'access', version: 3, state: 'open',
    receivedAt: Date.now() - 3600_000, dueAt: Date.now() + 20 * 24 * 3600_000,
    holder: { email: 'vale@test.oqupa', mine: true }, request: {},
    account: { uid: 'uAna', exists: true, name: 'Ana Lucía Ruiz' }, ownCase: false,
    decisions: ['answered'], reasons: [], outcome: null, export: null, history: [], ...over,
  }
}
const correction = (over: Partial<DataCase> = {}) => dataCase({
  caseId: 'data.correction_uAna', type: 'correction', decisions: ['corrected', 'declined'],
  reasons: ['already_correct', 'self_service', 'not_held'], request: { correction: 'Mi apellido es Ruiz, no Ruis.' }, ...over,
})
const deletion = (over: Partial<DataCase> = {}) => dataCase({
  caseId: 'data.deletion_uAna', type: 'deletion', decisions: ['deleted', 'declined'], reasons: ['titular_first'], ...over,
})

function open(id: string) {
  return render(
    <MemoryRouter initialEntries={[`/app/equipo-oqupa/datos/${encodeURIComponent(id)}`]}>
      <Routes><Route path="/app/equipo-oqupa/datos/:caseId" element={<DatosCasePage />} /></Routes>
    </MemoryRouter>,
  )
}
const button = (name: string | RegExp) => screen.getByRole('button', { name })

beforeEach(() => {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true }
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false }
  for (const f of [...Object.values(ops), ...Object.values(datos)]) f.mockReset()
  who.email = 'vale@test.oqupa'
})

describe('one data request', () => {
  it('a teammate without Privacidad: the server is asked (and logs), nothing shows', async () => {
    who.email = 'renzo@test.oqupa'
    datos.get.mockRejectedValue(new OpsError('permission-denied', 'x'))
    open('data.access_uAna')
    expect(await screen.findByText('No tienes acceso a esta página')).toBeDefined()
    expect(datos.get).toHaveBeenCalledWith('data.access_uAna')
    expect(screen.queryByText('Ana Lucía Ruiz')).toBeNull()
  })

  it('access: shows the legal time, says what she gets, and one press sends and closes', async () => {
    datos.get.mockResolvedValue(dataCase())
    datos.decide.mockResolvedValue({ status: 'answered', caseId: 'data.access_uAna', version: 4 })
    open('data.access_uAna')
    expect(await screen.findByText('Ana Lucía Ruiz')).toBeDefined()
    expect(screen.getByText('20 días hábiles')).toBeDefined()
    expect(screen.getByText(/su copia está lista/)).toBeDefined()
    fireEvent.click(button('Enviar y cerrar'))
    expect(datos.decide).toHaveBeenCalledWith('data.access_uAna', 3, 'answered', undefined)
    expect(await screen.findByText(/Caso cerrado/)).toBeDefined()
  })

  it('only the holder decides: not held, the button is off and says why', async () => {
    datos.get.mockResolvedValue(dataCase({ holder: null }))
    open('data.access_uAna')
    expect(await screen.findByText('Nadie lo tiene.')).toBeDefined()
    expect(button('Enviar y cerrar').getAttribute('aria-disabled')).toBe('true')
    expect(screen.getAllByText('Tómalo para decidir.').length).toBeGreaterThan(0)
    fireEvent.click(button('Tomar'))
    expect(ops.take).toHaveBeenCalledWith('data.access_uAna', {})
  })

  it('held by someone else: read only, with «Tomarlo»', async () => {
    datos.get.mockResolvedValue(dataCase({ holder: { email: 'renzo@test.oqupa', mine: false } }))
    open('data.access_uAna')
    expect(await screen.findByText(/Renzo Aguilar tiene este caso/)).toBeDefined()
    expect(button('Enviar y cerrar').getAttribute('aria-disabled')).toBe('true')
  })

  it('a case about herself is said first and cannot be sent', async () => {
    datos.get.mockResolvedValue(dataCase({ ownCase: true }))
    open('data.access_uAna')
    expect(await screen.findByText('Este caso es sobre ti.')).toBeDefined()
    expect(button('Enviar y cerrar').getAttribute('aria-disabled')).toBe('true')
  })

  it('correction: reads what she wrote; «Enviar y cerrar» waits for «Confirmo que hice el cambio»', async () => {
    datos.get.mockResolvedValue(correction())
    datos.decide.mockResolvedValue({ status: 'corrected', caseId: 'data.correction_uAna', version: 4 })
    open('data.correction_uAna')
    expect(await screen.findByText('Mi apellido es Ruiz, no Ruis.')).toBeDefined()
    expect(button('Enviar y cerrar').getAttribute('aria-disabled')).toBe('true')
    expect(screen.getByText('Confirma que ya hiciste el cambio.')).toBeDefined()
    fireEvent.click(screen.getByRole('checkbox', { name: 'Confirmo que hice el cambio' }))
    expect(button('Enviar y cerrar').getAttribute('aria-disabled')).toBe(null)
    fireEvent.click(button('Enviar y cerrar'))
    expect(datos.decide).toHaveBeenCalledWith('data.correction_uAna', 3, 'corrected', undefined)
  })

  it('correction declined needs a coded reason', async () => {
    datos.get.mockResolvedValue(correction())
    datos.decide.mockResolvedValue({ status: 'declined', caseId: 'data.correction_uAna', version: 4 })
    open('data.correction_uAna')
    await screen.findByText('Mi apellido es Ruiz, no Ruis.')
    fireEvent.click(screen.getByRole('radio', { name: /No corresponde/ }))
    expect(button('Enviar y cerrar').getAttribute('aria-disabled')).toBe('true')
    expect(screen.getByText('Elige el motivo.')).toBeDefined()
    fireEvent.click(screen.getByRole('radio', { name: /Lo puede cambiar ella misma/ }))
    fireEvent.click(button('Enviar y cerrar'))
    expect(datos.decide).toHaveBeenCalledWith('data.correction_uAna', 3, 'declined', 'self_service')
  })

  it('deletion: asks to confirm, then calls the decision', async () => {
    datos.get.mockResolvedValue(deletion())
    datos.decide.mockResolvedValue({ status: 'deleted', caseId: 'data.deletion_uAna', version: 5 })
    open('data.deletion_uAna')
    await screen.findByText('Ana Lucía Ruiz')
    fireEvent.click(button('Eliminar la cuenta y cerrar'))
    expect(datos.decide).not.toHaveBeenCalled()
    const dialog = await screen.findByRole('dialog', { hidden: true })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Eliminar la cuenta', hidden: true }))
    expect(datos.decide).toHaveBeenCalledWith('data.deletion_uAna', 3, 'deleted', undefined)
  })

  it('deletion refused by the path: the server sentence is shown and the case stays', async () => {
    datos.get.mockResolvedValue(deletion())
    datos.decide.mockResolvedValue({ status: 'titular', caseId: 'data.deletion_uAna', sentence: 'Administra una inmobiliaria en Oqupa: primero debe pasarla.' })
    open('data.deletion_uAna')
    await screen.findByText('Ana Lucía Ruiz')
    fireEvent.click(button('Eliminar la cuenta y cerrar'))
    const dialog = await screen.findByRole('dialog', { hidden: true })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Eliminar la cuenta', hidden: true }))
    expect(await screen.findByText('Administra una inmobiliaria en Oqupa: primero debe pasarla.')).toBeDefined()
    expect(datos.get).toHaveBeenCalledTimes(2)
  })

  it('deletion declined «Primero su inmobiliaria» sends titular_first', async () => {
    datos.get.mockResolvedValue(deletion())
    datos.decide.mockResolvedValue({ status: 'declined', caseId: 'data.deletion_uAna', version: 5 })
    open('data.deletion_uAna')
    await screen.findByText('Ana Lucía Ruiz')
    fireEvent.click(screen.getByRole('radio', { name: /Primero su inmobiliaria/ }))
    fireEvent.click(button('Enviar y cerrar'))
    expect(datos.decide).toHaveBeenCalledWith('data.deletion_uAna', 3, 'declined', 'titular_first')
  })

  it('a stale version is said and the case is read again', async () => {
    datos.get.mockResolvedValue(dataCase())
    datos.decide.mockResolvedValue({ status: 'stale', caseId: 'data.access_uAna', version: 9 })
    open('data.access_uAna')
    await screen.findByText('Ana Lucía Ruiz')
    fireEvent.click(button('Enviar y cerrar'))
    expect(await screen.findByText(/El caso cambió mientras mirabas/)).toBeDefined()
    expect(datos.get).toHaveBeenCalledTimes(2)
  })

  it('a deletion is confirmed first even when her account is already gone', async () => {
    datos.get.mockResolvedValue(deletion({ account: { uid: 'uAna', exists: false, name: null } }))
    open('data.deletion_uAna')
    await screen.findByText('Nada: su cuenta ya no existe.')
    fireEvent.click(button('Eliminar la cuenta y cerrar'))
    expect(datos.decide).not.toHaveBeenCalled()
    expect(await screen.findByRole('dialog', { hidden: true })).toBeDefined()
  })

  it('a request with no decision available cannot be sent', async () => {
    datos.get.mockResolvedValue(dataCase({ decisions: [] }))
    open('data.access_uAna')
    await screen.findByText('Ana Lucía Ruiz')
    expect(button('Enviar y cerrar').getAttribute('aria-disabled')).toBe('true')
  })

  it('an unknown kind from the server is an error, never a crash', async () => {
    datos.get.mockResolvedValue({ ...dataCase(), type: 'oppose' })
    open('data.access_uAna')
    expect(await screen.findByText('No pudimos cargar la cola')).toBeDefined()
  })

  it('her account is gone: nothing is sent to her and the case just closes', async () => {
    datos.get.mockResolvedValue(dataCase({ account: { uid: 'uAna', exists: false, name: null } }))
    open('data.access_uAna')
    expect(await screen.findAllByText(/ya no existe/i)).not.toHaveLength(0)
    expect(screen.getByText('Nada: su cuenta ya no existe.')).toBeDefined()
    expect(button('Cerrar el caso').getAttribute('aria-disabled')).toBe(null)
  })

  it('a closed access case shows the copy waiting and until when', async () => {
    datos.get.mockResolvedValue(dataCase({ state: 'closed', outcome: 'answered', holder: null, export: { createdAt: Date.now(), expiresAt: Date.now() + 6 * 24 * 3600_000 } }))
    open('data.access_uAna')
    expect(await screen.findByText('Copia enviada.')).toBeDefined()
    expect(screen.getByText(/La copia espera hasta el/)).toBeDefined()
    expect(screen.queryByRole('button', { name: 'Enviar y cerrar' })).toBeNull()
  })

  it('never offers the rights the server does not have', async () => {
    datos.get.mockResolvedValue(dataCase())
    open('data.access_uAna')
    await screen.findByText('Ana Lucía Ruiz')
    expect(screen.queryByText(/oponerse|oposición|subsan|defecto|boleta|comprobante/i)).toBeNull()
  })
})
