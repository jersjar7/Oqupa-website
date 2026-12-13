// ASI-02 — ENVIAR POR WHATSAPP on the website. Opens the person's own
// WhatsApp through wa.me (the app on a phone, WhatsApp Web or the desktop app
// on a computer) with the text written, and the buyer's chat only when the
// server gave a number (none before la asistente, AS-01). Oqupa never sends
// the message. The window is opened inside the click, before the server
// builds the text, so a browser never blocks it as a pop-up.
import type { Failure } from './visitasService'

export function waLink(text: string, phone: string | null): string {
  const digits = phone ? phone.replace(/\D/g, '') : ''
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`
}

export async function openWhatsApp(
  getMessage: () => Promise<{ ok: true; text: string; phone: string | null } | Failure>,
): Promise<{ ok: true } | { ok: false; message: string }> {
  const win = window.open('', '_blank')
  const out = await getMessage()
  if (!out.ok) {
    win?.close()
    return { ok: false, message: out.message }
  }
  const url = waLink(out.text, out.phone)
  if (win) {
    try { win.opener = null } catch { /* cross-origin already */ }
    win.location.href = url
  } else {
    window.location.href = url
  }
  return { ok: true }
}
