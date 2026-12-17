// @vitest-environment jsdom
// PUB-31 gate, one asesor's MVCS number (concept M9): the number he typed
// beside what the reviewer copies; Confirmar, No figura, Figura pero no
// vigente, each with its email shown first; only the holder decides; a
// teammate without Verificar sees nothing; a case about herself is refused.
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, fireEvent, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import type { MvcsCase } from '../mvcs/mvcsApi'

const ops = vi.hoisted(() => ({ list: vi.fn(), take: vi.fn(), release: vi.fn() }))
const mvcs = vi.hoisted(() => ({ get: vi.fn(), decide: vi.fn() }))
const who = vi.hoisted(() => ({ email: 'vero@test.oqupa' }))
vi.mock('../opsApi', async (orig) => ({ ...(await orig<typeof import('../opsApi')>()), opsApi: ops }))
vi.mock('../mvcs/mvcsApi', () => ({ mvcsApi: mvcs }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: () => ({ user: { email: who.email }, isLoading: false, isInitialized: true }) }))
vi.mock('@/app/features/access/people', async (orig) => (await import('./peopleMock')).peopleMock(orig as never))

import MvcsCasePage from '../pages/MvcsCasePage'
import { OpsError } from '../opsApi'

const CASE = 'mvcs.check_uAna'
const TYPED = '00042' // a fake number

function mvcsCase(over: Partial<MvcsCase> = {}): MvcsCase {
  return {
    caseId: CASE, version: 4, state: 'open', openedAt: Date.now() - 3600_000, dueAt: Date.now() + 30 * 3600_000,
    holder: { email: 'vero@test.oqupa', mine: true },
    applicant: { uid: 'uAna', name: 'Ana Lucía Ruiz', applicationStatus: 'approved', accountExists: true },
    typedNumber: TYPED, recordState: 'pendiente', ownCase: false, outcome: null, history: [],
    registryUrl: 'https://agenteinmobiliario.vivienda.gob.pe/AgentesInmobiliarios.aspx',
    ...over,
  }
}

function open() {
  return render(
    <MemoryRouter initialEntries={[`/app/equipo-oqupa/registro-asesores/${encodeURIComponent(CASE)}`]}>
      <Routes><Route path="/app/equipo-oqupa/registro-asesores/:caseId" element={<MvcsCasePage />} /></Routes>
    </MemoryRouter>,
  )
}

const registryBox = () => screen.getByLabelText('N.º en el registro MVCS')
const button = (name: string | RegExp) => screen.getByRole('button', { name })

beforeEach(() => {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true }
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false }
  for (const f of [...Object.values(ops), ...Object.values(mvcs)]) f.mockReset()
  who.email = 'vero@test.oqupa'
})

describe('one MVCS case', () => {
  it('a teammate without Verificar: the server is asked (and logs), nothing of the case shows', async () => {
    who.email = 'vale@test.oqupa'
    mvcs.get.mockRejectedValue(new OpsError('permission-denied', 'No tienes acceso a esta página.'))
    open()
    expect(await screen.findByText('No tienes acceso a esta página')).toBeDefined()
    expect(mvcs.get).toHaveBeenCalledWith(CASE)
    expect(screen.queryByText(/Ana Lucía|00042/)).toBeNull()
  })

  it('the switch off: the tools are not available, nothing shows', async () => {
    mvcs.get.mockRejectedValue(new OpsError('failed-precondition', 'Esta herramienta aún no está disponible.'))
    open()
    expect(await screen.findByText(/aún no/i)).toBeDefined()
    expect(screen.queryByText('Ana Lucía Ruiz')).toBeNull()
  })

  it('shows the typed number beside the registry box, and the registry opens elsewhere', async () => {
    mvcs.get.mockResolvedValue(mvcsCase())
    open()
    expect(await screen.findByRole('heading', { name: 'Ana Lucía Ruiz' })).toBeDefined()
    expect(screen.getByTestId('typed-number').textContent).toBe(TYPED)
    expect(screen.getByRole('link', { name: /Abrir el registro/ }).getAttribute('target')).toBe('_blank')
    expect(screen.getByRole('radio', { name: /Confirmar/ })).toBeDefined()
    expect(screen.getByRole('radio', { name: /No figura/ })).toBeDefined()
    expect(screen.getByRole('radio', { name: /Figura, pero no vigente/ })).toBeDefined()
  })

  it('Confirmar: needs the copied number and the name; shows the email; sends the registry\'s spelling', async () => {
    mvcs.get.mockResolvedValue(mvcsCase())
    mvcs.decide.mockResolvedValue({ status: 'confirmado', caseId: CASE, version: 5, mismatch: false, mailQueued: true })
    open()
    await screen.findByRole('heading', { name: 'Ana Lucía Ruiz' })
    expect(button('Confirmar y avisar').getAttribute('aria-disabled')).toBe('true')
    fireEvent.change(registryBox(), { target: { value: 'N.º 042' } })
    expect(screen.getByText('El número coincide')).toBeDefined()
    expect(button('Confirmar y avisar').getAttribute('aria-disabled')).toBe('true')
    fireEvent.click(screen.getByRole('checkbox', { name: /a su nombre/ }))
    expect(screen.getByText('Número y nombre coinciden')).toBeDefined()
    expect(screen.getByText(/^Tu perfil ya muestra «Registro\sMVCS\sN\.º\s042»\.$/)).toBeDefined()
    fireEvent.click(button('Confirmar y avisar'))
    expect(await screen.findByText('Confirmaste el registro de Ana Lucía Ruiz.')).toBeDefined()
    expect(mvcs.decide).toHaveBeenCalledWith(expect.objectContaining({ caseId: CASE, version: 4, typedNumber: TYPED }),
      { decision: 'confirm', registryNumber: '042', nameMatches: true })
  })

  it('a different number: the page says so and the email is «No encontramos tu registro»', async () => {
    mvcs.get.mockResolvedValue(mvcsCase())
    mvcs.decide.mockResolvedValue({ status: 'no_figura', caseId: CASE, version: 5, mismatch: true, mailQueued: true })
    open()
    await screen.findByRole('heading', { name: 'Ana Lucía Ruiz' })
    fireEvent.change(registryBox(), { target: { value: '00043' } })
    expect(screen.getByText('Los números no coinciden.')).toBeDefined()
    expect(screen.getByText(/así que se envía «No encontramos tu registro», no la confirmación/)).toBeDefined()
    expect(screen.getByText('No encontramos tu registro')).toBeDefined()
    fireEvent.click(screen.getByRole('checkbox', { name: /a su nombre/ }))
    fireEvent.click(button('Avisar que no figura'))
    expect(await screen.findByText(/El número no coincide con el registro: le pedimos a Ana Lucía Ruiz corregir el número\./)).toBeDefined()
  })

  it('No figura: no number needed; the email asks to correct it', async () => {
    mvcs.get.mockResolvedValue(mvcsCase())
    mvcs.decide.mockResolvedValue({ status: 'no_figura', caseId: CASE, version: 5, mismatch: false, mailQueued: true })
    open()
    await screen.findByRole('heading', { name: 'Ana Lucía Ruiz' })
    fireEvent.click(screen.getByRole('radio', { name: /No figura/ }))
    expect(screen.queryByLabelText('N.º en el registro MVCS')).toBeNull()
    expect(screen.getByText(/No encontramos el N\.º\s00042 en el Registro del Agente Inmobiliario/)).toBeDefined()
    expect(screen.getByText(/Corregir el número/)).toBeDefined()
    fireEvent.click(button('Avisar que no figura'))
    expect(await screen.findByText('Le pedimos a Ana Lucía Ruiz corregir el número.')).toBeDefined()
    expect(mvcs.decide).toHaveBeenCalledWith(expect.anything(), { decision: 'not_found' })
  })

  it('Figura pero no vigente: the copied number, no name box, «Tu registro no está vigente»', async () => {
    mvcs.get.mockResolvedValue(mvcsCase())
    mvcs.decide.mockResolvedValue({ status: 'no_vigente', caseId: CASE, version: 5, mismatch: false, mailQueued: false })
    open()
    await screen.findByRole('heading', { name: 'Ana Lucía Ruiz' })
    fireEvent.click(screen.getByRole('radio', { name: /Figura, pero no vigente/ }))
    expect(screen.queryByRole('checkbox', { name: /a su nombre/ })).toBeNull()
    expect(screen.getByTestId('registry-state').textContent).toBe('No vigente')
    fireEvent.change(registryBox(), { target: { value: '00042' } })
    expect(screen.getByText('Tu registro no está vigente')).toBeDefined()
    fireEvent.click(button('Avisar que no está vigente'))
    expect(await screen.findByText(/su registro no está vigente\. No le enviamos correo/)).toBeDefined()
    expect(mvcs.decide).toHaveBeenCalledWith(expect.anything(), { decision: 'not_current', registryNumber: '00042' })
  })

  it('held by someone else: read-only, no decision', async () => {
    mvcs.get.mockResolvedValue(mvcsCase({ holder: { email: 'luis@test.oqupa', mine: false } }))
    open()
    expect(await screen.findByText('Luis Paz tiene este caso.')).toBeDefined()
    expect(registryBox().hasAttribute('readonly')).toBe(true)
    expect(button('Confirmar y avisar').getAttribute('aria-disabled')).toBe('true')
  })

  it('unheld: TOMAR takes it', async () => {
    mvcs.get.mockResolvedValue(mvcsCase({ holder: null }))
    ops.take.mockResolvedValue({ status: 'taken', caseId: CASE, version: 5 })
    open()
    fireEvent.click(await screen.findByRole('button', { name: 'Tomar' }))
    expect(await screen.findByText('Tomaste el caso.')).toBeDefined()
    expect(ops.take).toHaveBeenCalledWith(CASE, {})
  })

  it('a case about the reviewer herself: said first, decision locked; the server refuses anyway', async () => {
    mvcs.get.mockResolvedValue(mvcsCase({ ownCase: true }))
    open()
    expect(await screen.findByText('Este caso es sobre ti.')).toBeDefined()
    expect(registryBox().hasAttribute('readonly')).toBe(true)
    expect(button('Confirmar y avisar').getAttribute('aria-disabled')).toBe('true')
  })

  it('the server\'s own refusal is shown in its words (a number confirmed for another account)', async () => {
    mvcs.get.mockResolvedValue(mvcsCase())
    mvcs.decide.mockRejectedValue(new OpsError('failed-precondition', 'Ese número ya está confirmado para otra cuenta de Oqupa. Revisa el nombre en el registro antes de confirmarlo.'))
    open()
    await screen.findByRole('heading', { name: 'Ana Lucía Ruiz' })
    fireEvent.change(registryBox(), { target: { value: '00042' } })
    fireEvent.click(screen.getByRole('checkbox', { name: /a su nombre/ }))
    fireEvent.click(button('Confirmar y avisar'))
    expect(await screen.findByText(/Ese número ya está confirmado para otra cuenta/)).toBeDefined()
  })

  it('a decided case shows the result and REABRIR', async () => {
    mvcs.get.mockResolvedValue(mvcsCase({ state: 'closed', outcome: 'confirmado', holder: null, history: [{ outcome: 'no-figura', mismatch: true, at: Date.UTC(2026, 11, 12, 15) }] }))
    mvcs.decide.mockResolvedValue({ status: 'reopened', caseId: CASE, version: 5, mailQueued: false })
    open()
    expect(await screen.findByText('Confirmado.')).toBeDefined()
    expect(screen.getByText(/^No figura: el registro mostraba otro número · /)).toBeDefined()
    expect(screen.queryByRole('radio', { name: /Confirmar/ })).toBeNull()
    fireEvent.click(button('Reabrir'))
    expect(mvcs.decide).not.toHaveBeenCalled() // a confirmed number leaves the profile only after a second yes
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByText(/deja de mostrar el número ahora/)).toBeDefined()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Reabrir' }))
    expect(await screen.findByText(/Reabriste el caso/)).toBeDefined()
    expect(mvcs.decide).toHaveBeenCalledWith(expect.anything(), { decision: 'reopen' })
  })
})
