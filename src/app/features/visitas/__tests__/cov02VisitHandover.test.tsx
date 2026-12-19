// @vitest-environment jsdom
// COV-02 — the visit handed over to him, in the agenda's side panel, as drawn
// (concept w-visit-handover F32): a soft-green card with a white SIN CONFIRMAR
// label and «Te pasaron esta visita de … Tienes hasta … para confirmarla.»;
// CANCELAR and CONFIRMAR VISITA at the bottom (no CAMBIAR HORA until he
// confirms), no reminders until then. `drawn` off: ASI-02/LEAD-06 as built.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, within } from '@testing-library/react'
import type { AgendaVisit } from '../visitasService'

vi.mock('../visitasService', async (orig) => ({
  ...(await orig<typeof import('../visitasService')>()),
  noticeMessage: vi.fn(async () => ({ ok: true, text: '' })),
}))

import VisitDrawer from '../components/VisitDrawer'

HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) { this.setAttribute('open', '') }
HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) { this.removeAttribute('open') }

// 12:00 Lima, Tuesday 15 December 2026.
const NOW = new Date('2026-12-15T17:00:00Z')

const handed: AgendaVisit = {
  visitId: 'v1', version: 3, accountKey: 'me', listingId: 'l1', leadId: 'lead-1',
  start: '2026-12-16T17:00:00.000Z', end: '2026-12-16T17:45:00.000Z', local: '2026-12-16 12:00',
  buyerName: 'Pedro Castillo', bookedVia: 'asesor', bookedAt: null,
  reminderAt: '2026-12-16T13:00:00.000Z', reminderSentAt: null,
  handover: { state: 'unconfirmed', confirmBy: '2026-12-15T23:00:00.000Z', overdue: false, fromName: 'Carla Zapata' },
  listing: {
    title: 'Depto. en Castilla', photo: null, active: true, district: 'Castilla', operationType: 'alquiler',
    price: 1400, currency: 'PEN', propertyType: 'departamento', bedrooms: 2, areaM2: 68,
  },
} as AgendaVisit

const props = {
  cancelled: false, notice: null, moving: false, remindersOn: true, now: NOW, confirming: false,
  onClose: vi.fn(), onMove: vi.fn(), onCancel: vi.fn(), onSendNotice: vi.fn(), onAnswered: vi.fn(), onSendReminder: vi.fn(), onConfirm: vi.fn(),
}

beforeEach(() => { vi.clearAllMocks() })

describe('drawn (switch on)', () => {
  it('the soft-green card: SIN CONFIRMAR, who handed it over and until when', () => {
    render(<VisitDrawer {...props} visit={handed} drawn />)
    const card = screen.getByTestId('handover-card')
    expect(within(card).getByText('Sin confirmar')).toBeTruthy()
    expect(within(card).getByText('Te pasaron esta visita de Carla Zapata. Tienes hasta hoy, 18:00 para confirmarla.')).toBeTruthy()
  })

  it('CANCELAR and CONFIRMAR VISITA at the bottom; no CAMBIAR HORA and no reminders until he confirms', () => {
    render(<VisitDrawer {...props} visit={handed} drawn />)
    const bar = screen.getByTestId('drawer-actions')
    expect(within(bar).getByRole('button', { name: 'Cancelar' })).toBeTruthy()
    const confirm = within(bar).getByRole('button', { name: 'Confirmar visita' })
    expect(confirm.getAttribute('data-variant')).toBe('main')
    expect(screen.getAllByRole('button', { name: 'Confirmar visita' })).toHaveLength(1)
    expect(screen.queryByRole('button', { name: 'Cambiar hora' })).toBeNull()
    expect(screen.queryByRole('region', { name: 'Recordatorios' })).toBeNull()
    fireEvent.click(confirm)
    expect(props.onConfirm).toHaveBeenCalledTimes(1)
    fireEvent.click(within(bar).getByRole('button', { name: 'Cancelar' }))
    expect(props.onCancel).toHaveBeenCalledTimes(1)
  })

  it('while the confirm is on its way, CANCELAR waits too', () => {
    render(<VisitDrawer {...props} confirming visit={handed} drawn />)
    const bar = screen.getByTestId('drawer-actions')
    const cancel = within(bar).getByRole('button', { name: 'Cancelar' })
    expect(cancel.getAttribute('aria-disabled')).toBe('true')
    fireEvent.click(cancel)
    expect(props.onCancel).not.toHaveBeenCalled()
  })

  it('the buyer line says «Agendada», never «La agendaste tú»', () => {
    render(<VisitDrawer {...props} visit={handed} drawn />)
    expect(screen.getByText('Pedro Castillo')).toBeTruthy()
    expect(screen.getByText('Agendada')).toBeTruthy()
    expect(screen.queryByText(/La agendaste tú/)).toBeNull()
  })

  it('once confirmed: CAMBIAR HORA and the reminders are back', () => {
    render(<VisitDrawer {...props} visit={{ ...handed, handover: { state: 'confirmed' } }} drawn />)
    expect(screen.queryByTestId('handover-card')).toBeNull()
    expect(screen.getByRole('button', { name: 'Cambiar hora' })).toBeTruthy()
    expect(screen.getByRole('region', { name: 'Recordatorios' })).toBeTruthy()
  })
})

describe('switch off: as built', () => {
  it('the pill and the confirm button in the body; CAMBIAR HORA stays at the bottom', () => {
    render(<VisitDrawer {...props} visit={handed} />)
    expect(screen.queryByTestId('handover-card')).toBeNull()
    expect(screen.getByRole('button', { name: 'Confirmar visita' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Cambiar hora' })).toBeTruthy()
  })
})
