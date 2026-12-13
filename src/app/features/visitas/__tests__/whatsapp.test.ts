// @vitest-environment jsdom
// ASI-02 — ENVIAR POR WHATSAPP on the website opens the person's own
// WhatsApp (wa.me: the app on a phone, WhatsApp Web or the desktop app on a
// computer) with the text written; Oqupa never sends it. The window is opened
// in the click itself, before the server builds the text, so no browser
// blocks it as a pop-up.
import { describe, it, expect, vi, afterEach } from 'vitest'
import { openWhatsApp, waLink } from '../whatsapp'

afterEach(() => { vi.restoreAllMocks() })

describe('the link', () => {
  it('the text percent-encoded (spaces %20, never +); the number digits only', () => {
    expect(waLink('Hola, Daniel. ¿Le queda bien?', null)).toBe('https://wa.me/?text=Hola%2C%20Daniel.%20%C2%BFLe%20queda%20bien%3F')
    expect(waLink('Hola', '51 900-000-000')).toBe('https://wa.me/51900000000?text=Hola')
  })
})

describe('opening it', () => {
  it('opens a window at once, then sends it to WhatsApp with the server’s text', async () => {
    const win = { location: { href: '' }, close: vi.fn(), opener: {} as unknown }
    const open = vi.spyOn(window, 'open').mockReturnValue(win as unknown as Window)
    let resolve!: (v: { ok: true; text: string; phone: string | null }) => void
    const pending = openWhatsApp(() => new Promise((r) => { resolve = r }))
    expect(open).toHaveBeenCalledTimes(1)
    resolve({ ok: true, text: 'Hola', phone: null })
    await expect(pending).resolves.toEqual({ ok: true })
    expect(win.location.href).toBe('https://wa.me/?text=Hola')
    expect(win.opener).toBeNull()
  })
  it('a refusal closes the window and says why', async () => {
    const win = { location: { href: '' }, close: vi.fn(), opener: null }
    vi.spyOn(window, 'open').mockReturnValue(win as unknown as Window)
    const out = await openWhatsApp(async () => ({ ok: false, code: 'invalid', message: 'Esta visita ya empezó.' }))
    expect(out).toEqual({ ok: false, message: 'Esta visita ya empezó.' })
    expect(win.close).toHaveBeenCalled()
  })
})
