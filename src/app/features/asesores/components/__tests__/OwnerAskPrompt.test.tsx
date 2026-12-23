// @vitest-environment jsdom
// NEG-15c — the website answer page for the owner whose asesor joined an
// inmobiliaria (concept E10 over Mis propiedades, L87 on a phone, E11's toast;
// ADR-099 #9). The email's buttons land here (?tuAsesor=<listingId>).
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react'

const svc = vi.hoisted(() => ({ mine: vi.fn(), answer: vi.fn() }))
vi.mock('../../services/ownerAskService', () => ({
  readOwnerAsks: (...a: unknown[]) => svc.mine(...a),
  answerOwnerAsk: (...a: unknown[]) => svc.answer(...a),
  newIdempotencyKey: () => 'key-1',
}))

import OwnerAskPrompt from '../OwnerAskPrompt'
import type { OwnerAsk } from '../../lib/ownerAsk'

const EXP = Date.parse('2027-01-03T15:00:00Z')
const ASK: OwnerAsk = {
  listingId: 'L1', asesorName: 'Miguel Castro', photoKey: null, inmName: 'Sol del Norte',
  district: 'Castilla', propertyType: 'casa', expiresAt: EXP,
}

const props = (extra: Partial<Parameters<typeof OwnerAskPrompt>[0]> = {}) => ({
  uid: 'owner-1',
  on: true,
  lapse: true,
  openListingId: null as string | null,
  now: () => Date.parse('2026-12-20T15:00:00Z'),
  onKept: vi.fn(),
  onChooseOther: vi.fn(),
  onAnswered: vi.fn(),
  onClosed: vi.fn(),
  ...extra,
})

let desktop = true
beforeEach(() => {
  desktop = true
  window.matchMedia = ((q: string) => ({
    matches: desktop, media: q, addEventListener() {}, removeEventListener() {},
  })) as unknown as typeof window.matchMedia
  svc.mine.mockReset(); svc.answer.mockReset()
  try { localStorage.clear() } catch { /* none */ }
  HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) { this.setAttribute('open', '') }
  HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) { this.removeAttribute('open') }
})

describe('OwnerAskPrompt', () => {
  it('shows the question as drawn, SEGUIR CON MIGUEL first, with the date', async () => {
    svc.mine.mockResolvedValue([ASK])
    render(<OwnerAskPrompt {...props()} />)
    expect(await screen.findByText('Miguel Castro ahora trabaja en Sol del Norte')).toBeTruthy()
    expect(screen.getByText('Te ayuda con tu casa en Castilla')).toBeTruthy()
    expect(screen.getByText(/Si no respondes hasta el 2 de enero, los compradores te escribirán a ti\./)).toBeTruthy()
    // Wait for the window's buttons to be accessible (under a loaded full suite the text can land first).
    await screen.findByRole('button', { name: 'Seguir con Miguel' })
    const buttons = screen.getAllByRole('button').map((b) => b.textContent)
    const keep = buttons.indexOf('Seguir con Miguel')
    expect(keep).toBeGreaterThanOrEqual(0)
    expect(keep).toBeLessThan(buttons.indexOf('Elegir otro asesor'))
    expect(buttons.indexOf('Elegir otro asesor')).toBeLessThan(buttons.indexOf('Ya no quiero ayuda'))
  })

  it('SEGUIR sends keep for her house; E11\'s toast follows', async () => {
    svc.mine.mockResolvedValue([ASK])
    svc.answer.mockResolvedValue({ ok: true })
    const p = props()
    render(<OwnerAskPrompt {...p} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Seguir con Miguel' }))
    await waitFor(() => expect(p.onKept).toHaveBeenCalledWith('Sigues con Miguel. Sol del Norte también verá los mensajes de tu casa.'))
    expect(svc.answer).toHaveBeenCalledWith({ listingId: 'L1', uid: 'owner-1', answer: 'keep', idempotencyKey: 'key-1' })
    expect(screen.queryByText('Miguel Castro ahora trabaja en Sol del Norte')).toBeNull()
  })

  it('ELEGIR OTRO ASESOR ends him and opens Asesores interesados for that house', async () => {
    svc.mine.mockResolvedValue([ASK])
    svc.answer.mockResolvedValue({ ok: true })
    const p = props()
    render(<OwnerAskPrompt {...p} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Elegir otro asesor' }))
    await waitFor(() => expect(p.onChooseOther).toHaveBeenCalledWith('L1'))
    expect(svc.answer.mock.calls[0]![0]).toMatchObject({ answer: 'other' })
  })

  it('«Ya no quiero ayuda» sends none', async () => {
    svc.mine.mockResolvedValue([ASK])
    svc.answer.mockResolvedValue({ ok: true })
    const p = props()
    render(<OwnerAskPrompt {...p} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Ya no quiero ayuda' }))
    await waitFor(() => expect(p.onAnswered).toHaveBeenCalled())
    expect(svc.answer.mock.calls[0]![0]).toMatchObject({ answer: 'none' })
  })

  it('a refusal stays in the window, in Spanish; nothing else happens', async () => {
    svc.mine.mockResolvedValue([ASK])
    svc.answer.mockResolvedValue({ ok: false, code: 'invalid', message: 'Esta pregunta ya no está abierta. Tu casa sigue igual.' })
    const p = props()
    render(<OwnerAskPrompt {...p} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Seguir con Miguel' }))
    expect(await screen.findByText('Esta pregunta ya no está abierta. Tu casa sigue igual.')).toBeTruthy()
    expect(p.onKept).not.toHaveBeenCalled()
  })

  it('closing answers nothing, and it is not shown again until the next reminder date', async () => {
    svc.mine.mockResolvedValue([ASK])
    const p = props()
    const { unmount } = render(<OwnerAskPrompt {...p} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Cerrar' }))
    expect(svc.answer).not.toHaveBeenCalled()
    unmount()
    render(<OwnerAskPrompt {...props()} />)
    await act(async () => { await Promise.resolve() })
    expect(screen.queryByText('Miguel Castro ahora trabaja en Sol del Norte')).toBeNull()
    render(<OwnerAskPrompt {...props({ now: () => Date.parse('2026-12-27T15:00:00Z') })} />)
    expect(await screen.findByText('Miguel Castro ahora trabaja en Sol del Norte')).toBeTruthy()
  })

  it('from the email (?tuAsesor=L1): that question opens even if shown before', async () => {
    svc.mine.mockResolvedValue([ASK])
    const { unmount } = render(<OwnerAskPrompt {...props()} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Cerrar' }))
    unmount()
    render(<OwnerAskPrompt {...props({ openListingId: 'L1' })} />)
    expect(await screen.findByText('Miguel Castro ahora trabaja en Sol del Norte')).toBeTruthy()
  })

  it('switch off: nothing read, nothing shown', async () => {
    render(<OwnerAskPrompt {...props({ on: false })} />)
    await act(async () => { await Promise.resolve() })
    expect(svc.mine).not.toHaveBeenCalled()
  })

  it('on a phone (L87): a full page «Tu asesor», the same question and order', async () => {
    desktop = false
    svc.mine.mockResolvedValue([ASK])
    render(<OwnerAskPrompt {...props()} />)
    expect(await screen.findByRole('dialog', { name: 'Tu asesor' })).toBeTruthy()
    expect(screen.getByText('Miguel Castro ahora trabaja en Sol del Norte')).toBeTruthy()
    const buttons = screen.getAllByRole('button').map((b) => b.textContent)
    expect(buttons.indexOf('Seguir con Miguel')).toBeLessThan(buttons.indexOf('Elegir otro asesor'))
  })

  it('review r1: after closing one question, another house\'s question waits for the next visit', async () => {
    const L2 = { ...ASK, listingId: 'L2', district: 'Piura' }
    svc.mine.mockResolvedValue([ASK, L2])
    const p = props({ openListingId: 'L1' })
    const { rerender } = render(<OwnerAskPrompt {...p} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Cerrar' }))
    // The page drops ?tuAsesor= after a close.
    rerender(<OwnerAskPrompt {...p} openListingId={null} />)
    await act(async () => { await Promise.resolve() })
    expect(screen.queryByText('Te ayuda con tu casa en Piura')).toBeNull()
  })

  it('review r1: while her answer is being sent, closing does nothing', async () => {
    svc.mine.mockResolvedValue([ASK])
    let finish: (v: unknown) => void = () => {}
    svc.answer.mockReturnValue(new Promise((r) => { finish = r }))
    const p = props()
    render(<OwnerAskPrompt {...p} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Seguir con Miguel' }))
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar' }))
    expect(p.onClosed).not.toHaveBeenCalled()
    await act(async () => { finish({ ok: true }) })
    await waitFor(() => expect(p.onKept).toHaveBeenCalled())
  })

  it('the title is Header 2 (22 px serif, balanced lines) as E10 and L90 draw it', async () => {
    svc.mine.mockResolvedValue([ASK])
    render(<OwnerAskPrompt {...props()} />)
    const h = await screen.findByText('Miguel Castro ahora trabaja en Sol del Norte')
    expect(h.className).toContain('text-[22px]')
    expect(h.className).toContain('text-wrap:balance')
  })
})
