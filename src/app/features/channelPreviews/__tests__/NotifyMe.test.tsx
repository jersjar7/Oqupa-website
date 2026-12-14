// @vitest-environment jsdom
// IA-17 — «Avísame cuando esté» on the website: the same record as the app's
// (IA-16 follow-up, platform spec 13 §6.1): runCommand notificationPrefs.interest
// {feature}, as herself in her personal account. Interest only; no date.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'

const h = vi.hoisted(() => ({ send: vi.fn(), uid: 'carla' as string | null }))
vi.mock('@/app/features/contactos/contactosService', () => ({ send: (...a: unknown[]) => h.send(...a) }))
vi.mock('@/stores/authStore', () => ({
  useAuthStore: (sel: (s: unknown) => unknown) => sel({ firebaseUser: h.uid ? { uid: h.uid } : null }),
}))

import { notifyWhenReady, NOTIFY_FAILED } from '../channelInterestService'
import NotifyMeButton from '../components/NotifyMeButton'

beforeEach(() => {
  h.send.mockReset()
  h.uid = 'carla'
})

describe('channelInterestService', () => {
  it('sends notificationPrefs.interest for the feature, as herself, target her own user', async () => {
    h.send.mockResolvedValue({ ok: true, data: { status: 'applied', feature: 'instagram', already: false } })
    const out = await notifyWhenReady('carla', 'instagram', 'k-1')
    expect(out).toEqual({ ok: true, already: false })
    expect(h.send).toHaveBeenCalledWith('notificationPrefs.interest', 'carla', { kind: 'user', id: 'carla' },
      { feature: 'instagram' }, 'k-1', NOTIFY_FAILED)
  })
  it('already recorded is not an error', async () => {
    h.send.mockResolvedValue({ ok: true, data: { status: 'applied', already: true } })
    expect(await notifyWhenReady('carla', 'facebook', 'k-2')).toEqual({ ok: true, already: true })
  })
  it('a refusal keeps the server\'s words', async () => {
    h.send.mockResolvedValue({ ok: false, code: 'not_available', message: 'Esto no está disponible.' })
    expect(await notifyWhenReady('carla', 'facebook', 'k-3')).toEqual({ ok: false, code: 'not_available', message: 'Esto no está disponible.' })
  })
})

describe('NotifyMeButton', () => {
  it('one click records it, then one quiet line that promises no date', async () => {
    h.send.mockResolvedValue({ ok: true, data: { status: 'applied', already: false } })
    render(<NotifyMeButton channel="instagram" />)
    fireEvent.click(screen.getByRole('button', { name: 'Avísame cuando esté' }))
    expect(await screen.findByText('Te avisaremos cuando se pueda conectar.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Avísame cuando esté' })).toBeNull()
    expect(h.send).toHaveBeenCalledTimes(1)
    expect(h.send.mock.calls[0]![3]).toEqual({ feature: 'instagram' })
    expect(document.body.textContent).not.toMatch(/enero|diciembre|pronto|semana|\bmes\b|días|mañana|\b20\d\d\b/i)
  })
  it('a refusal shows its words and leaves the button; a lost answer is retried with the same key', async () => {
    h.send.mockResolvedValueOnce({ ok: false, code: 'error', message: NOTIFY_FAILED })
    render(<NotifyMeButton channel="facebook" />)
    fireEvent.click(screen.getByRole('button', { name: 'Avísame cuando esté' }))
    expect((await screen.findByRole('alert')).textContent).toBe(NOTIFY_FAILED)
    h.send.mockResolvedValueOnce({ ok: true, data: { status: 'applied', already: true } })
    fireEvent.click(screen.getByRole('button', { name: 'Avísame cuando esté' }))
    expect(await screen.findByText('Te avisaremos cuando se pueda conectar.')).toBeTruthy()
    expect(h.send.mock.calls[1]![4]).toBe(h.send.mock.calls[0]![4])
    expect(h.send.mock.calls[0]![3]).toEqual({ feature: 'facebook' })
  })
  it('a refusal that is an answer gets a new key next time', async () => {
    h.send.mockResolvedValue({ ok: false, code: 'rate_limited', message: 'Espera un momento.' })
    render(<NotifyMeButton channel="instagram" />)
    fireEvent.click(screen.getByRole('button', { name: 'Avísame cuando esté' }))
    await screen.findByRole('alert')
    fireEvent.click(screen.getByRole('button', { name: 'Avísame cuando esté' }))
    await vi.waitFor(() => expect(h.send).toHaveBeenCalledTimes(2))
    expect(h.send.mock.calls[1]![4]).not.toBe(h.send.mock.calls[0]![4])
  })
  it('signed out: asks to sign in again and sends nothing', async () => {
    h.uid = null
    render(<NotifyMeButton channel="instagram" />)
    fireEvent.click(screen.getByRole('button', { name: 'Avísame cuando esté' }))
    expect((await screen.findByRole('alert')).textContent).toBe('Vuelve a iniciar sesión.')
    expect(h.send).not.toHaveBeenCalled()
  })
})
