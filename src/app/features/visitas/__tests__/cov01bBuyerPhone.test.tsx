// @vitest-environment jsdom
// COV-01b — the visit drawer's buyer, as drawn (concept w-visit-handover):
// the buyer's number half hidden («+51 913 *** 227») and a WhatsApp circle,
// only when the server gives the number to the person running the visit
// (`visit.buyerContact`). No number: the line as before and no button.
// `drawn` off (webConceptAlign): the number is never asked for.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import type { AgendaVisit } from '../visitasService'

const svc = vi.hoisted(() => ({ buyerContact: vi.fn() }))
vi.mock('../visitasService', async (orig) => ({
  ...(await orig<typeof import('../visitasService')>()),
  noticeMessage: vi.fn(async () => ({ ok: true, text: '' })),
  buyerContact: (...a: unknown[]) => svc.buyerContact(...a),
}))

import VisitDrawer from '../components/VisitDrawer'
import { maskedPhone } from '../visitasWords'

HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) { this.setAttribute('open', '') }
HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) { this.removeAttribute('open') }

const NOW = new Date('2026-12-15T17:00:00Z')

const visit: AgendaVisit = {
  visitId: 'v1', version: 3, accountKey: 'me', listingId: 'l1', leadId: 'lead-1',
  start: '2026-12-16T17:00:00.000Z', end: '2026-12-16T17:45:00.000Z', local: '2026-12-16 12:00',
  buyerName: 'Pedro Castillo', bookedVia: 'asesor', bookedAt: null,
  reminderAt: null, reminderSentAt: null, handover: null,
  listing: {
    title: 'Depto. en Castilla', photo: null, active: true, district: 'Castilla', operationType: 'alquiler',
    price: 1400, currency: 'PEN', propertyType: 'departamento', bedrooms: 2, areaM2: 68,
  },
} as AgendaVisit

const props = {
  cancelled: false, notice: null, moving: false, remindersOn: false, now: NOW, confirming: false,
  onClose: vi.fn(), onMove: vi.fn(), onCancel: vi.fn(), onSendNotice: vi.fn(), onAnswered: vi.fn(), onSendReminder: vi.fn(), onConfirm: vi.fn(),
}

beforeEach(() => { svc.buyerContact.mockReset() })

describe('maskedPhone', () => {
  it('half hidden as drawn', () => {
    expect(maskedPhone('51913456227')).toBe('+51 913 *** 227')
    expect(maskedPhone('14155550123')).toBe('+1415 *** 123')
    expect(maskedPhone('12')).toBeNull()
  })
})

describe('drawn (switch on)', () => {
  it('the person running it: the number half hidden and a WhatsApp link to that chat', async () => {
    svc.buyerContact.mockResolvedValue('51913456227')
    render(<VisitDrawer {...props} visit={visit} drawn />)
    expect(await screen.findByText('+51 913 *** 227')).toBeTruthy()
    expect(svc.buyerContact).toHaveBeenCalledWith(visit)
    const link = screen.getByRole('link', { name: 'WhatsApp de la persona' })
    expect(link.getAttribute('href')).toBe('https://wa.me/51913456227')
    expect(link.getAttribute('target')).toBe('_blank')
    expect(link.getAttribute('rel')).toContain('noopener')
    // The whole number is never written on the page.
    expect(document.body.textContent).not.toContain('913456227')
  })

  it('no number for him: «Agendada …» as before and no button', async () => {
    svc.buyerContact.mockResolvedValue(null)
    render(<VisitDrawer {...props} visit={visit} drawn />)
    await waitFor(() => expect(svc.buyerContact).toHaveBeenCalled())
    expect(screen.queryByRole('link', { name: 'WhatsApp de la persona' })).toBeNull()
    expect(screen.queryByText(/\*\*\*/)).toBeNull()
  })

  it('a cancelled visit: never asked', () => {
    render(<VisitDrawer {...props} cancelled visit={visit} drawn />)
    expect(svc.buyerContact).not.toHaveBeenCalled()
  })
})

describe('switch off', () => {
  it('the number is never asked for', () => {
    render(<VisitDrawer {...props} visit={visit} />)
    expect(svc.buyerContact).not.toHaveBeenCalled()
    expect(screen.queryByRole('link', { name: 'WhatsApp de la persona' })).toBeNull()
  })
})
