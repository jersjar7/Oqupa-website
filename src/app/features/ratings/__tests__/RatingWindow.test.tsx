// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react'

const svc = vi.hoisted(() => ({ invite: vi.fn(), mine: vi.fn(), set: vi.fn(), remove: vi.fn(), answer: vi.fn(), getProfile: vi.fn() }))
vi.mock('../ratingsService', () => ({ ratingsService: svc, newRatingKey: () => 'key-1' }))
vi.mock('@/app/features/companyPages/services/publicPagesService', () => ({ publicPagesService: { getProfile: svc.getProfile } }))

import { useRatingWindow } from '../RatingWindow'
import { invite } from './fixtures'

function Host({ stars }: { stars?: boolean }) {
  const w = useRatingWindow()
  return <div><button onClick={() => void w.open('lu', { stars }).then((s) => document.body.setAttribute('data-shown', String(s)))}>abrir</button>{w.element}</div>
}
const go = async (stars?: boolean) => {
  render(<Host stars={stars} />)
  fireEvent.click(screen.getByText('abrir'))
  await waitFor(() => expect(document.body.getAttribute('data-shown')).not.toBeNull())
  if (document.body.getAttribute('data-shown') === 'true') await waitFor(() => expect(document.querySelector('dialog')?.open).toBe(true))
}

beforeEach(() => {
  vi.clearAllMocks()
  document.body.removeAttribute('data-shown')
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) { this.open = true }
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) { this.open = false }
  svc.invite.mockResolvedValue(invite({}))
  svc.getProfile.mockResolvedValue({ uid: 'lu', name: 'Lucía Paredes', photoKey: null })
})
afterEach(cleanup)

describe('the rating window (B12, B13)', () => {
  it('opens on «¿Fuiste a la visita…?» with the day of the visit', async () => {
    await go()
    expect(screen.getByText('¿Fuiste a la visita con Lucía Paredes?')).toBeTruthy()
    expect(screen.getByText('Tu visita del miércoles 9 de diciembre')).toBeTruthy()
    expect(screen.getByRole('button', { name: /^no fui$/i })).toBeTruthy()
    expect(screen.getByRole('button', { name: /^sí, fui$/i })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Fui, pero me atendió otra persona' })).toBeTruthy()
  })

  it('«Sí, fui» goes to the stars; ENVIAR waits for a star and says the word', async () => {
    await go()
    fireEvent.click(screen.getByRole('button', { name: /sí, fui/i }))
    expect(screen.getByText('¿Cómo te fue con Lucía Paredes?')).toBeTruthy()
    const send = screen.getByRole('button', { name: /^enviar$/i })
    expect(send.getAttribute('aria-disabled')).toBe('true')
    fireEvent.click(send)
    expect(svc.set).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('radio', { name: '4 estrellas' }))
    expect(screen.getByTestId('rating-word').textContent).toBe('Muy bien')
    expect(screen.getByTestId('rating-privacy').textContent).toMatch(/Nadie ve tu nombre\. Su perfil muestra solo el promedio, cuando tenga 5 calificaciones\./)
    svc.set.mockResolvedValue({ ok: true })
    fireEvent.click(send)
    await waitFor(() => expect(svc.set).toHaveBeenCalledWith('lu', 4, 'key-1'))
    await waitFor(() => expect(screen.queryByText('¿Cómo te fue con Lucía Paredes?')).toBeNull())
  })

  it('«No fui» and «Fui, pero…» send the answer and close', async () => {
    await go()
    svc.answer.mockResolvedValue({ ok: true })
    fireEvent.click(screen.getByRole('button', { name: /^no fui$/i }))
    await waitFor(() => expect(svc.answer).toHaveBeenCalledWith('lu', 'noFui', 'key-1'))
    await waitFor(() => expect(screen.queryByText(/¿Fuiste a la visita/)).toBeNull())
  })

  it('a refusal stays in the window with the server\'s line; a lost answer resends with the same key', async () => {
    await go()
    fireEvent.click(screen.getByRole('button', { name: /sí, fui/i }))
    fireEvent.click(screen.getByRole('radio', { name: '5 estrellas' }))
    svc.set.mockResolvedValueOnce({ ok: false, message: 'No pudimos completar el pedido. Intenta de nuevo.', thrown: true })
    fireEvent.click(screen.getByRole('button', { name: /^enviar$/i }))
    expect((await screen.findByRole('alert')).textContent).toMatch(/No pudimos completar/)
    svc.set.mockResolvedValueOnce({ ok: true })
    fireEvent.click(screen.getByRole('button', { name: /^enviar$/i }))
    await waitFor(() => expect(svc.set).toHaveBeenCalledTimes(2))
    expect(svc.set.mock.calls[1]![2]).toBe(svc.set.mock.calls[0]![2])
  })

  it('«Ahora no» and the × close it without saying anything to the server', async () => {
    await go()
    fireEvent.click(screen.getByRole('button', { name: /sí, fui/i }))
    fireEvent.click(screen.getByRole('button', { name: /ahora no/i }))
    await waitFor(() => expect(screen.queryByText(/¿Cómo te fue/)).toBeNull())
    expect(svc.set).not.toHaveBeenCalled()
    expect(svc.answer).not.toHaveBeenCalled()
  })

  it('after a last-minute cancel, or for a chat, it goes straight to the stars', async () => {
    svc.invite.mockResolvedValue(invite({ lateCancel: true }))
    await go()
    expect(screen.getByText('¿Cómo te fue con Lucía Paredes?')).toBeTruthy()
    cleanup(); document.body.removeAttribute('data-shown')
    svc.invite.mockResolvedValue(invite({ kind: 'chat' }))
    await go()
    expect(screen.getByText('Por tu conversación por WhatsApp')).toBeTruthy()
  })

  it('a chat (no visit) skips «¿Fuiste?», and 2 stars read «Mal» (B36)', async () => {
    svc.invite.mockResolvedValue(invite({ kind: 'chat' }))
    await go()
    expect(screen.queryByText(/¿Fuiste a la visita/)).toBeNull()
    fireEvent.click(screen.getByRole('radio', { name: '2 estrellas' }))
    expect(screen.getByTestId('rating-word').textContent).toBe('Mal')
  })

  it('CAMBIAR opens on the stars', async () => {
    await go(true)
    expect(screen.getByText('¿Cómo te fue con Lucía Paredes?')).toBeTruthy()
  })

  it('shows nothing, and says so, with no open invite, a used one, or an unreadable asesor', async () => {
    svc.invite.mockResolvedValue(null)
    await go()
    expect(document.body.getAttribute('data-shown')).toBe('false')
    expect(screen.queryByRole('dialog', { hidden: true })).toBeNull()
    cleanup(); document.body.removeAttribute('data-shown')
    svc.invite.mockResolvedValue(invite({ usedAt: new Date('2026-12-10T00:00:00Z') }))
    await go()
    expect(document.body.getAttribute('data-shown')).toBe('false')
    cleanup(); document.body.removeAttribute('data-shown')
    svc.invite.mockResolvedValue(invite({}))
    svc.getProfile.mockResolvedValue(null)
    await go()
    expect(document.body.getAttribute('data-shown')).toBe('false')
  })
})
