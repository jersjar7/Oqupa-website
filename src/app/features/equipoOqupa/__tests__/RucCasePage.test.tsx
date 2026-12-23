// @vitest-environment jsdom
// PUB-29 gate, one RUC (concept M3–M5): approve → «Verificada» shows; ask for a
// vigencia de poder; reject with each reason's message; only the holder
// decides; a teammate without Verificar sees nothing; the identity result only.
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, fireEvent, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import type { RucCase } from '../ruc/rucApi'

const ops = vi.hoisted(() => ({ list: vi.fn(), take: vi.fn(), release: vi.fn() }))
const ruc = vi.hoisted(() => ({ get: vi.fn(), decide: vi.fn() }))
const who = vi.hoisted(() => ({ email: 'vero@test.oqupa' }))
vi.mock('../opsApi', async (orig) => ({ ...(await orig<typeof import('../opsApi')>()), opsApi: ops }))
vi.mock('../ruc/rucApi', () => ({ rucApi: ruc }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: () => ({ user: { email: who.email }, isLoading: false, isInitialized: true }) }))
vi.mock('@/app/features/access/people', async (orig) => (await import('./peopleMock')).peopleMock(orig as never))

import RucCasePage from '../pages/RucCasePage'
import { OpsError } from '../opsApi'

const FAKE_RUC = '20000000001'
const CASE = 'ruc.check_inmNorte'

function rucCase(over: Partial<RucCase> = {}): RucCase {
  return {
    caseId: CASE, version: 3, state: 'open', openedAt: Date.now() - 3600_000, dueAt: Date.now() + 6 * 3600_000,
    holder: { email: 'vero@test.oqupa', mine: true },
    inmobiliaria: { id: 'inmNorte', name: 'Norte Hogar', status: 'active', rucState: 'pending', reviewAccount: false },
    legal: { ruc: FAKE_RUC, legalName: 'NORTE HOGAR INMOBILIARIA S.A.C.', padron: { state: 'found', reason: null, estado: 'ACTIVO', condicion: 'HABIDO', date: '2026-12-15' }, unchecked: false },
    titular: { name: 'Gabriela Ojeda', recordName: 'Gabriela Ojeda Saavedra', namesDiffer: false, providers: ['google.com'], accountAgeDays: 12, emailVerified: true, phoneVerified: true, phonePeru: true },
    request: null,
    document: null,
    ...over,
  }
}

function open(caseId = CASE) {
  return render(
    <MemoryRouter initialEntries={[`/app/equipo-oqupa/verificar-ruc/${encodeURIComponent(caseId)}`]}>
      <Routes><Route path="/app/equipo-oqupa/verificar-ruc/:caseId" element={<RucCasePage />} /></Routes>
    </MemoryRouter>,
  )
}

function fillRepresentative() {
  fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: 'OJEDA SAAVEDRA GABRIELA' } })
  fireEvent.change(screen.getByLabelText('Cargo'), { target: { value: 'Gerente general' } })
  fireEvent.click(screen.getByRole('checkbox', { name: /Revisé la lista completa/ }))
  fireEvent.click(screen.getByRole('checkbox', { name: /Es la persona que lo pide/ }))
}

beforeEach(() => {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true }
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false }
  for (const f of [...Object.values(ops), ...Object.values(ruc)]) f.mockReset()
  who.email = 'vero@test.oqupa'
})

describe('one RUC case', () => {
  it('a teammate without Verificar: the server is asked (and logs), nothing of the case shows', async () => {
    who.email = 'vale@test.oqupa'
    ruc.get.mockRejectedValue(new OpsError('permission-denied', 'No tienes acceso a esta página.'))
    open()
    expect(await screen.findByText('No tienes acceso a esta página')).toBeDefined()
    expect(ruc.get).toHaveBeenCalledWith(CASE)
    expect(screen.queryByText(/Norte Hogar|20000000001/)).toBeNull()
  })

  it('shows SUNAT\'s padrón, who asks (results only) and the approval message', async () => {
    ruc.get.mockResolvedValue(rucCase())
    open()
    expect(await screen.findByRole('heading', { name: 'Norte Hogar' })).toBeDefined()
    expect(screen.getByText(FAKE_RUC)).toBeDefined()
    expect(screen.getByText('Activo')).toBeDefined()
    expect(screen.getByText('Habido')).toBeDefined()
    expect(screen.getByText('Verificado, de Perú')).toBeDefined()
    expect(screen.getByText(/Revisamos el RUC de Norte Hogar en SUNAT y confirmamos/)).toBeDefined()
    expect(screen.getByRole('link', { name: /Consulta RUC/ }).getAttribute('target')).toBe('_blank')
  })

  it('approve: only after the representative is typed and both checks are ticked; then «Verificada» shows', async () => {
    ruc.get.mockResolvedValueOnce(rucCase())
    ruc.get.mockResolvedValue(rucCase({ state: 'closed', version: 4, holder: null, inmobiliaria: { id: 'inmNorte', name: 'Norte Hogar', status: 'active', rucState: 'verified', reviewAccount: false } }))
    ruc.decide.mockResolvedValue({ status: 'approved', caseId: CASE, version: 4, mailQueued: true })
    open()
    const button = await screen.findByRole('button', { name: 'Aprobar y avisar' })
    expect(button.getAttribute('aria-disabled')).toBe('true')
    fillRepresentative()
    expect(button.getAttribute('aria-disabled')).toBeNull()
    fireEvent.click(button)
    expect(ruc.decide).toHaveBeenCalledWith(CASE, 3, {
      decision: 'approve', representative: { name: 'OJEDA SAAVEDRA GABRIELA', role: 'Gerente general' },
      checkedFullList: true, isRequester: true, basis: 'consulta_ruc', sunatByHand: false,
    })
    expect(await screen.findByText('Verificada')).toBeDefined()
    expect(screen.getByText(/ya muestra Verificada/)).toBeDefined()
    // A decided case shows the result, not an empty form.
    expect(screen.queryByRole('button', { name: 'Aprobar y avisar' })).toBeNull()
    expect(screen.queryByLabelText('Nombre')).toBeNull()
  })

  it('no habido: approval is refused on screen, and Rechazar starts on that reason with its message', async () => {
    ruc.get.mockResolvedValue(rucCase({ legal: { ruc: FAKE_RUC, legalName: 'X', padron: { state: 'found', reason: null, estado: 'ACTIVO', condicion: 'NO HABIDO', date: '2026-12-15' }, unchecked: false } }))
    ruc.decide.mockResolvedValue({ status: 'rejected', caseId: CASE, version: 4, mailQueued: true })
    open()
    expect(await screen.findByText('Solo verificamos un RUC activo y habido.')).toBeDefined()
    // It starts on Rechazar: no approval message is shown for a RUC that cannot be verified.
    expect(screen.getByRole('radio', { name: /Rechazar/ }).getAttribute('aria-checked')).toBe('true')
    expect(screen.queryByText(/confirmamos que eres su representante legal/)).toBeNull()
    fireEvent.click(screen.getByRole('radio', { name: /Aprobar/ }))
    fillRepresentative()
    expect(screen.getByRole('button', { name: 'Aprobar y avisar' }).getAttribute('aria-disabled')).toBe('true')
    fireEvent.click(screen.getByRole('radio', { name: /Rechazar/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }))
    const dialog = await screen.findByRole('dialog', { name: 'Rechazar' })
    expect(within(dialog).getByRole('radio', { name: /El RUC no está activo o no es habido/ }).getAttribute('aria-checked')).toBe('true')
    expect(within(dialog).getByText(/no figura como activo y habido/)).toBeDefined()
    // Each reason shows its own message.
    fireEvent.click(within(dialog).getByRole('radio', { name: /En SUNAT figura otra persona/ }))
    expect(within(dialog).getByText(/no figuras entre sus representantes legales/)).toBeDefined()
    fireEvent.click(within(dialog).getByRole('radio', { name: /Otro motivo/ }))
    expect(within(dialog).getByRole('button', { name: /Rechazar y avisar/ }).getAttribute('aria-disabled')).toBe('true')
    fireEvent.change(within(dialog).getByLabelText('El motivo, en una frase'), { target: { value: 'La vigencia de poder que enviaste está vencida.' } })
    expect(within(dialog).getAllByText('La vigencia de poder que enviaste está vencida.').length).toBeGreaterThan(0)
    fireEvent.click(within(dialog).getByRole('button', { name: /Rechazar y avisar/ }))
    expect(ruc.decide).toHaveBeenCalledWith(CASE, 3, { decision: 'reject', reason: 'other', reasonText: 'La vigencia de poder que enviaste está vencida.' })
  })

  it('En SUNAT figura otra persona: asks for the initials (never a name) and sends them', async () => {
    ruc.get.mockResolvedValue(rucCase())
    ruc.decide.mockResolvedValue({ status: 'rejected', caseId: CASE, version: 4, mailQueued: true })
    open()
    fireEvent.click(await screen.findByRole('radio', { name: /Rechazar/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }))
    const dialog = await screen.findByRole('dialog', { name: 'Rechazar' })
    fireEvent.click(within(dialog).getByRole('radio', { name: /En SUNAT figura otra persona/ }))
    const field = within(dialog).getByLabelText('Iniciales de quien figura en SUNAT')
    const send = within(dialog).getByRole('button', { name: /Rechazar y avisar/ })
    expect(send.getAttribute('aria-disabled')).toBe('true')
    fireEvent.change(field, { target: { value: 'Raúl Zapata' } })
    expect(send.getAttribute('aria-disabled')).toBe('true')
    expect(within(dialog).getByText(/Solo las iniciales, nunca el nombre/)).toBeDefined()
    fireEvent.change(field, { target: { value: 'r z' } })
    expect(send.getAttribute('aria-disabled')).not.toBe('true')
    expect(within(dialog).getByText('Falta un paso para verificar Norte Hogar', { exact: false })).toBeDefined()
    fireEvent.click(send)
    expect(ruc.decide).toHaveBeenCalledWith(CASE, 3, { decision: 'reject', reason: 'not_representative', representativeInitials: 'R. Z.' })
  })

  it('pedir un documento: the vigencia de poder, with the message she receives', async () => {
    ruc.get.mockResolvedValue(rucCase())
    ruc.decide.mockResolvedValue({ status: 'asked', caseId: CASE, version: 4, mailQueued: true })
    open()
    fireEvent.click(await screen.findByRole('radio', { name: /Pedir un documento/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }))
    const dialog = await screen.findByRole('dialog', { name: 'Pedir un documento' })
    expect(within(dialog).getByText(/necesitamos tu vigencia de poder de SUNARP/)).toBeDefined()
    expect(within(dialog).getByText(/El plazo de 1 día se detiene/)).toBeDefined()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Enviar' }))
    expect(ruc.decide).toHaveBeenCalledWith(CASE, 3, { decision: 'ask', doc: 'vigencia_poder' })
    expect(await screen.findByText('Pedimos el documento. El plazo se detiene hasta que llegue.')).toBeDefined()
  })

  it('no verified email: asking is refused on screen (the link would reach nobody)', async () => {
    ruc.get.mockResolvedValue(rucCase({ titular: { ...rucCase().titular!, emailVerified: false } }))
    open()
    fireEvent.click(await screen.findByRole('radio', { name: /Pedir un documento/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }))
    const dialog = await screen.findByRole('dialog', { name: 'Pedir un documento' })
    expect(within(dialog).getByRole('button', { name: 'Enviar' }).getAttribute('aria-disabled')).toBe('true')
    expect(within(dialog).getByText('Su correo no está verificado: el enlace no le llegaría.')).toBeDefined()
  })

  it('waiting for the document: the clock is stopped and says until when', async () => {
    ruc.get.mockResolvedValue(rucCase({ request: { requestId: 'r1', state: 'open', doc: 'vigencia_poder', docLabel: null, askedAt: Date.now() - 60_000, expiresAt: Date.now() + 7 * 86400_000 } }))
    open()
    expect(await screen.findByText(/^Pedimos la vigencia de poder/)).toBeDefined()
    expect(screen.getByText(/El plazo de 1 día se detiene hasta que llegue/)).toBeDefined()
    expect(screen.getAllByText('Esperando un documento').length).toBeGreaterThan(0)
  })

  it('a document arrived: approve on it, and opening it asks the server (logged)', async () => {
    const titular = { ...rucCase().titular!, phonePeru: false, phoneVerified: false }
    ruc.get.mockResolvedValue(rucCase({ titular, document: { requestId: 'r1', contentType: 'image/png', bytes: 412 * 1024, at: Date.now() - 60_000 } }))
    open()
    expect(await screen.findByText(/PNG · 412 KB/)).toBeDefined()
    fillRepresentative()
    // With no Peruvian phone, only the document can carry the approval; it is chosen by default.
    expect(screen.getByRole('button', { name: 'Aprobar y avisar' }).getAttribute('aria-disabled')).toBeNull()
    fireEvent.click(screen.getByRole('radio', { name: 'Consulta RUC' }))
    expect(screen.getByRole('button', { name: 'Aprobar y avisar' }).getAttribute('aria-disabled')).toBe('true')
    expect(screen.getByText('Sin celular peruano verificado: aprueba solo con un documento.')).toBeDefined()
    fireEvent.click(screen.getByRole('button', { name: 'Ver documento' }))
    expect(ruc.get).toHaveBeenLastCalledWith(CASE, true)
  })

  it('someone else holds it: read-only, TOMARLO on the version shown', async () => {
    ruc.get.mockResolvedValue(rucCase({ holder: { email: 'luis@test.oqupa', mine: false } }))
    ops.take.mockResolvedValue({ status: 'taken', caseId: CASE, version: 4, from: 'luis@test.oqupa' })
    open()
    expect(await screen.findByText('Luis Paz tiene este caso.')).toBeDefined()
    expect(screen.queryByRole('checkbox', { name: /Revisé la lista completa/ })).toBeNull()
    expect(screen.getByRole('button', { name: 'Aprobar y avisar' }).getAttribute('aria-disabled')).toBe('true')
    fireEvent.click(screen.getByRole('button', { name: 'Tomarlo' }))
    expect(ops.take).toHaveBeenCalledWith(CASE, { takeOver: true, version: 3 })
  })

  it('a stale decision says so and reloads', async () => {
    ruc.get.mockResolvedValue(rucCase())
    ruc.decide.mockResolvedValue({ status: 'stale', caseId: CASE, version: 5 })
    open()
    await screen.findByRole('button', { name: 'Aprobar y avisar' })
    fillRepresentative()
    fireEvent.click(screen.getByRole('button', { name: 'Aprobar y avisar' }))
    expect(await screen.findByText(/El caso cambió mientras lo mirabas/)).toBeDefined()
    expect(ruc.get).toHaveBeenCalledTimes(2)
  })

  it('a refusal the server words for the reviewer is shown as written', async () => {
    ruc.get.mockResolvedValue(rucCase())
    ruc.decide.mockRejectedValue(new OpsError('failed-precondition', 'No puedes decidir el caso de una inmobiliaria de la que formas parte. Suéltalo para que lo tome otra persona del equipo.'))
    open()
    await screen.findByRole('button', { name: 'Aprobar y avisar' })
    fillRepresentative()
    fireEvent.click(screen.getByRole('button', { name: 'Aprobar y avisar' }))
    expect(await screen.findByText(/No puedes decidir el caso de una inmobiliaria de la que formas parte/)).toBeDefined()
  })
})
