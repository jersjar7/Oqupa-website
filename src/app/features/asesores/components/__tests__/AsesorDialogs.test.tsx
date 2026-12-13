// @vitest-environment jsdom
// PUB-16 — "¿Trabajar con Miguel?" (w-chosen) and "¿Dejar de trabajar con
// Miguel?" (w-x-stopagent). With the gateway on they run representation.choose
// / representation.stop; off (production) they keep today's invitation and
// today's removal, and say so.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'

const svc = vi.hoisted(() => ({ choose: vi.fn(), stop: vi.fn() }))
vi.mock('../../services/asesorChoiceService', () => ({
  chooseAsesor: (...a: unknown[]) => svc.choose(...a),
  stopAsesor: (...a: unknown[]) => svc.stop(...a),
  newIdempotencyKey: () => 'key-1',
}))
const legacy = vi.hoisted(() => ({ assign: vi.fn(), unassign: vi.fn() }))
vi.mock('@/services/firestoreService', () => ({
  firestoreService: {
    assignRealtorToListing: (...a: unknown[]) => legacy.assign(...a),
    unassignRealtor: (...a: unknown[]) => legacy.unassign(...a),
  },
}))
vi.mock('@/stores/authStore', () => ({
  useAuthStore: (sel: (s: unknown) => unknown) => sel({ firebaseUser: { uid: 'owner-1' }, user: { id: 'owner-1' } }),
}))

import ChooseAsesorDialog from '../ChooseAsesorDialog'
import StopAsesorDialog from '../StopAsesorDialog'

const MIGUEL = {
  id: 'L1_m', realtorId: 'm', realtorName: 'Miguel Castro', realtorBusinessName: '', realtorPhone: '+51900000001', claimedAt: new Date(),
}

function wrap(ui: ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>)
}
const btn = (name: string | RegExp) => screen.getByRole('button', { name })

beforeEach(() => {
  svc.choose.mockReset(); svc.stop.mockReset(); legacy.assign.mockReset(); legacy.unassign.mockReset()
})

describe('ChooseAsesorDialog', () => {
  it('gateway on, a first choice: the app\'s question and line; SÍ, ELEGIR runs representation.choose', async () => {
    svc.choose.mockResolvedValue({ ok: true })
    const onDone = vi.fn()
    wrap(<ChooseAsesorDialog listingId="L1" claim={MIGUEL} gatewayOn currentFirst={null} onClose={vi.fn()} onDone={onDone} />)
    expect(screen.getByRole('alertdialog', { name: '¿Trabajar con Miguel?' })).toBeTruthy()
    expect(screen.getByText('Asesor independiente')).toBeTruthy()
    expect(screen.getByText('Miguel recibe tu WhatsApp.')).toBeTruthy()
    expect(screen.getByText('MC')).toBeTruthy()
    fireEvent.click(btn('Sí, elegir a Miguel'))
    await waitFor(() => expect(onDone).toHaveBeenCalledWith('chosen', 'Miguel'))
    expect(svc.choose).toHaveBeenCalledWith({ listingId: 'L1', uid: 'owner-1', asesorUid: 'm', idempotencyKey: 'key-1' })
    expect(legacy.assign).not.toHaveBeenCalled()
  })

  it('Cambiar: the switch line names who stops receiving the messages', () => {
    wrap(<ChooseAsesorDialog listingId="L1" claim={{ ...MIGUEL, realtorName: 'Rosa Chunga', realtorBusinessName: 'Grupo Tallán' }} gatewayOn currentFirst="Miguel" onClose={vi.fn()} onDone={vi.fn()} />)
    expect(screen.getByText('Rosa recibe tu WhatsApp. Miguel deja de recibir los mensajes de compradores.')).toBeTruthy()
    expect(screen.getByText('Grupo Tallán')).toBeTruthy()
    expect(btn('Sí, cambiar a Rosa')).toBeTruthy()
  })

  it('a refusal stays in the window with the server\'s words; nothing else happens', async () => {
    svc.choose.mockResolvedValue({ ok: false, code: 'invalid', message: 'Este asesor no tiene WhatsApp en su perfil. Elige a otro.' })
    const onDone = vi.fn()
    wrap(<ChooseAsesorDialog listingId="L1" claim={MIGUEL} gatewayOn currentFirst={null} onClose={vi.fn()} onDone={onDone} />)
    fireEvent.click(btn('Sí, elegir a Miguel'))
    expect(await screen.findByText('Este asesor no tiene WhatsApp en su perfil. Elige a otro.')).toBeTruthy()
    expect(onDone).not.toHaveBeenCalled()
  })

  it('gateway off (production): it says it is an invitation and sends today\'s', async () => {
    legacy.assign.mockResolvedValue(undefined)
    const onDone = vi.fn()
    wrap(<ChooseAsesorDialog listingId="L1" claim={MIGUEL} gatewayOn={false} currentFirst={null} onClose={vi.fn()} onDone={onDone} />)
    expect(screen.getByText('Le enviamos una invitación a Miguel. Cuando acepte, recibe los mensajes de compradores.')).toBeTruthy()
    fireEvent.click(btn('Sí, invitar a Miguel'))
    await waitFor(() => expect(onDone).toHaveBeenCalledWith('invited', 'Miguel'))
    expect(legacy.assign).toHaveBeenCalledWith('L1', 'm', '+51900000001')
    expect(svc.choose).not.toHaveBeenCalled()
  })

  it('Cancelar changes nothing', () => {
    const onClose = vi.fn()
    wrap(<ChooseAsesorDialog listingId="L1" claim={MIGUEL} gatewayOn currentFirst={null} onClose={onClose} onDone={vi.fn()} />)
    fireEvent.click(btn('Cancelar'))
    expect(onClose).toHaveBeenCalled()
    expect(svc.choose).not.toHaveBeenCalled()
  })
})

describe('StopAsesorDialog', () => {
  it('gateway on: the concept\'s question; DEJAR DE TRABAJAR runs representation.stop with the asesor she saw', async () => {
    svc.stop.mockResolvedValue({ ok: true })
    const onDone = vi.fn()
    wrap(<StopAsesorDialog listingId="L1" asesorUid="m" asesorName="Miguel Castro" home="tu casa en Castilla" pending={false} gatewayOn onClose={vi.fn()} onDone={onDone} />)
    expect(screen.getByRole('alertdialog', { name: '¿Dejar de trabajar con Miguel?' })).toBeTruthy()
    expect(screen.getByText('Tu casa en Castilla')).toBeTruthy()
    expect(screen.getByText('Los compradores te escribirán a ti. Puedes elegir otro asesor cuando quieras.')).toBeTruthy()
    fireEvent.click(btn('Dejar de trabajar'))
    await waitFor(() => expect(onDone).toHaveBeenCalledWith('stopped'))
    expect(svc.stop).toHaveBeenCalledWith({ listingId: 'L1', uid: 'owner-1', asesorUid: 'm', idempotencyKey: 'key-1' })
    expect(legacy.unassign).not.toHaveBeenCalled()
  })

  it('gateway off: today\'s removal', async () => {
    legacy.unassign.mockResolvedValue(undefined)
    const onDone = vi.fn()
    wrap(<StopAsesorDialog listingId="L1" asesorUid="m" asesorName="Miguel Castro" home="tu casa en Castilla" pending={false} gatewayOn={false} onClose={vi.fn()} onDone={onDone} />)
    fireEvent.click(btn('Dejar de trabajar'))
    await waitFor(() => expect(onDone).toHaveBeenCalledWith('stopped'))
    expect(legacy.unassign).toHaveBeenCalledWith('L1')
  })

  it('an invitation still pending is cancelled, in those words', async () => {
    svc.stop.mockResolvedValue({ ok: true })
    const onDone = vi.fn()
    wrap(<StopAsesorDialog listingId="L1" asesorUid="m" asesorName="Miguel Castro" home="tu casa en Castilla" pending gatewayOn onClose={vi.fn()} onDone={onDone} />)
    expect(screen.getByRole('alertdialog', { name: '¿Cancelar la invitación a Miguel?' })).toBeTruthy()
    fireEvent.click(btn('Cancelar invitación'))
    await waitFor(() => expect(onDone).toHaveBeenCalledWith('cancelled'))
  })

  it('a failure stays in the window with the reason', async () => {
    svc.stop.mockResolvedValue({ ok: false, code: 'invalid', message: 'Ya no trabajas con este asesor. Actualiza la página.' })
    const onDone = vi.fn()
    wrap(<StopAsesorDialog listingId="L1" asesorUid="m" asesorName="Miguel Castro" home="tu casa en Castilla" pending={false} gatewayOn onClose={vi.fn()} onDone={onDone} />)
    fireEvent.click(btn('Dejar de trabajar'))
    expect(await screen.findByText('Ya no trabajas con este asesor. Actualiza la página.')).toBeTruthy()
    expect(onDone).not.toHaveBeenCalled()
  })
})
