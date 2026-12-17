// @vitest-environment jsdom
import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'

/**
 * ALN-03 — the contact follow-up as drawn in batch B (w-followup,
 * w-followup-reply, w-followup-why, m-w-followup), behind the
 * webConceptAlign switch, in the same words as the app (ALN-02):
 * «asesor» when the number reached the asesor, a small line left of the (x)
 * saying when they wrote («Le escribiste hace 2 días»), «Ya no te interesa»
 * above «¿Por qué?», and a white window. Off: the card as before.
 */

const { toastMock, align } = vi.hoisted(() => ({ toastMock: vi.fn(), align: { on: false } }))
vi.mock('sonner', () => ({ toast: (...a: unknown[]) => toastMock(...a) }))
vi.mock('@/lib/conceptAlign', () => ({ useConceptAlign: () => align.on }))

import ContactFollowUpCard, { CONTACT_FOLLOW_UP_COPY } from '../ContactFollowUpCard'
import type { FollowUpSession } from '@/lib/contactFollowUpCoordinator'
import type { DueFollowUpCard } from '@/services/contactFollowUpService'

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) { this.setAttribute('open', '') }
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) { this.removeAttribute('open') }
})

const base: DueFollowUpCard = {
  card: 'wrote',
  listingId: 'L1',
  propertyType: 'departamento',
  operationType: 'alquiler',
  district: 'Urb. Piura',
  priceAmount: 1200,
  priceCurrency: 'PEN',
  photoKey: null,
  rentalDurationType: 'longTerm',
  contactRole: 'owner',
  // 2026-12-15 10:00 Lima.
  contactedAt: '2026-12-15T15:00:00.000Z',
}
// 2026-12-17 09:00 Lima.
const NOW = new Date('2026-12-17T14:00:00.000Z')
const session: FollowUpSession = { answer: async () => {}, stepShown: () => {} }
const show = (over: Partial<DueFollowUpCard> = {}) =>
  render(<ContactFollowUpCard card={{ ...base, ...over }} session={session} onDone={vi.fn()} now={() => NOW} />)

beforeEach(async () => {
  cleanup()
  await new Promise((r) => setTimeout(r, 0))
  toastMock.mockReset()
  align.on = true
})

describe('wroteAgo — counted in Lima days, the app’s words', () => {
  const ago = CONTACT_FOLLOW_UP_COPY.wroteAgo
  it('today, yesterday, then «hace N días»', () => {
    expect(ago(new Date('2026-12-17T13:00:00.000Z'), NOW)).toBe('Le escribiste hoy')
    expect(ago(new Date('2026-12-16T20:00:00.000Z'), NOW)).toBe('Le escribiste ayer')
    expect(ago(new Date('2026-12-15T15:00:00.000Z'), NOW)).toBe('Le escribiste hace 2 días')
    expect(ago(new Date('2026-12-10T15:00:00.000Z'), NOW)).toBe('Le escribiste hace 7 días')
  })
  it('a Lima evening is still that Lima day, whatever UTC says', () => {
    // 2026-12-16 23:30 Lima = 2026-12-17 04:30 UTC: yesterday in Lima.
    expect(ago(new Date('2026-12-17T04:30:00.000Z'), NOW)).toBe('Le escribiste ayer')
  })
  it('a date that cannot be counted gives no line, never «NaN»', () => {
    expect(ago(new Date('nope'), NOW)).toBeNull()
    expect(ago(new Date(8.64e15 + 1), NOW)).toBeNull()
  })
  it('a date ahead of now reads as today', () => {
    expect(ago(new Date('2026-12-20T15:00:00.000Z'), NOW)).toBe('Le escribiste hoy')
  })
})

describe('switch on — as drawn', () => {
  it('w-followup: when they wrote, left of the (x), and the owner question', () => {
    show()
    expect(screen.getByText('Le escribiste hace 2 días')).toBeTruthy()
    expect(screen.getByText('¿Pudiste contactar al dueño?')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'SÍ' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'TODAVÍA NO' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Cerrar' })).toBeTruthy()
  })
  it('the asesor’s number: «asesor», never «agente»', () => {
    show({ contactRole: 'agent' })
    expect(screen.getByText('¿Pudiste contactar al asesor?')).toBeTruthy()
    cleanup()
    show({ card: 'reply', contactRole: 'agent' })
    expect(screen.getByText('¿El asesor te respondió?')).toBeTruthy()
    expect(document.body.textContent).not.toMatch(/agente/)
  })
  it('w-followup-why: «Ya no te interesa» above «¿Por qué?», the reasons and Omitir', () => {
    show({ card: 'reply', contactedAt: '2026-12-13T15:00:00.000Z' })
    expect(screen.getByText('Le escribiste hace 4 días')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'YA NO ME INTERESA' }))
    expect(screen.getByText('Ya no te interesa')).toBeTruthy()
    expect(screen.queryByText(/Le escribiste/)).toBeNull()
    expect(screen.getByText('¿Por qué?')).toBeTruthy()
    for (const r of ['ENCONTRÉ OTRA', 'EL PRECIO', 'NO ME CONVENCIÓ', 'OTRO', 'Omitir']) {
      expect(screen.getByRole('button', { name: r })).toBeTruthy()
    }
  })
  it('an uncountable date from the server: no line', () => {
    show({ contactedAt: '-271821-04-19T00:00:00.000Z' })
    expect(document.body.textContent).not.toMatch(/NaN|Le escribiste/)
  })
  it('no contact date from the server: no line, the rest as drawn', () => {
    show({ contactedAt: null })
    expect(screen.queryByText(/Le escribiste/)).toBeNull()
    expect(screen.getByText('¿Pudiste contactar al dueño?')).toBeTruthy()
  })
  it('a white window, as drawn', () => {
    show()
    const panel = document.querySelector('dialog > div')!
    expect(panel.className).toMatch(/bg-white/)
    expect(panel.className).not.toMatch(/bg-cream/)
  })
})

describe('switch off — the card as before', () => {
  beforeEach(() => { align.on = false })
  it('«agente», no line about when they wrote, the cream window', () => {
    show({ contactRole: 'agent' })
    expect(screen.getByText('¿Pudiste contactar al agente?')).toBeTruthy()
    expect(screen.queryByText(/Le escribiste/)).toBeNull()
    expect(document.querySelector('dialog > div')!.className).toMatch(/bg-cream/)
  })
})
