// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react'

// DISC-21 (board w-contact / m-w-contact): the window that opens once the
// server has handed over the number. Computer: a QR that opens WhatsApp on
// the phone with the message ready, WhatsApp Web, and the number. Phone:
// WhatsApp, Llamar, Copiar número.

const { toastSuccess, toastError, toastDismiss } = vi.hoisted(() => ({ toastSuccess: vi.fn(), toastError: vi.fn(), toastDismiss: vi.fn() }))
vi.mock('sonner', () => ({ toast: { success: toastSuccess, error: toastError, dismiss: toastDismiss } }))

import ContactWindow from '../ContactWindow'

const GREETING = 'Hola Lucía, vi tu propiedad en Oqupa: Casa en Castilla por US$ 1,200. Me interesa obtener más información.'
const base = {
  open: true,
  onClose: vi.fn(),
  name: 'Lucía Paredes',
  line: 'Asesora',
  listingTitle: 'Casa en Castilla',
  listingFacts: 'US$ 1,200 · 3 hab. · 120 m²',
  photoUrl: null,
  phone: '+51912345678',
  greeting: GREETING,
  onWhatsApp: vi.fn(),
}

beforeEach(() => {
  vi.clearAllMocks()
  // jsdom has no <dialog> methods
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true }
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false }
})
afterEach(cleanup)

describe('on a computer', () => {
  it('names the person and the house', () => {
    render(<ContactWindow {...base} device="computer" />)
    expect(screen.getByText('Lucía Paredes')).toBeTruthy()
    expect(screen.getByText('Casa en Castilla')).toBeTruthy()
    expect(screen.getByText('US$ 1,200 · 3 hab. · 120 m²')).toBeTruthy()
  })

  it('draws a QR of the wa.me address with the message ready', async () => {
    render(<ContactWindow {...base} device="computer" />)
    const qr = await screen.findByRole('img', { name: /código QR para abrir WhatsApp/i })
    expect(qr.getAttribute('data-qr-text')).toBe(`https://wa.me/51912345678?text=${encodeURIComponent(GREETING)}`)
    expect(screen.getByText('Escanea con tu celular')).toBeTruthy()
    expect(screen.getByText('Se abre WhatsApp con un mensaje listo: “Hola Lucía, vi tu propiedad en Oqupa…”')).toBeTruthy()
  })

  it('Abrir WhatsApp Web opens the chat with the same message, in a new tab', () => {
    render(<ContactWindow {...base} device="computer" />)
    const link = screen.getByRole('link', { name: /abrir whatsapp web/i })
    expect(link.getAttribute('href')).toBe(`https://web.whatsapp.com/send?phone=51912345678&text=${encodeURIComponent(GREETING)}`)
    expect(link.getAttribute('target')).toBe('_blank')
    expect(link.getAttribute('rel')).toContain('noopener')
    fireEvent.click(link)
    expect(base.onWhatsApp).toHaveBeenCalledTimes(1)
  })

  it('the number is hidden until Ver número', () => {
    render(<ContactWindow {...base} device="computer" />)
    expect(screen.queryByText('+51 912 345 678')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /ver número/i }))
    expect(screen.getByText('+51 912 345 678')).toBeTruthy()
  })

  it('Copiar número copies the digits', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.assign(navigator, { clipboard: { writeText } })
    render(<ContactWindow {...base} device="computer" />)
    fireEvent.click(screen.getByRole('button', { name: /copiar número/i }))
    await waitFor(() => expect(writeText).toHaveBeenCalledWith('+51912345678'))
    expect(toastSuccess).toHaveBeenCalledWith('Número copiado')
  })

  it('closes with the ×', () => {
    render(<ContactWindow {...base} device="computer" />)
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar' }))
    expect(base.onClose).toHaveBeenCalled()
  })
})

describe('on a phone', () => {
  it('WhatsApp opens wa.me with the message; Llamar and Copiar número beside it; no QR', () => {
    render(<ContactWindow {...base} device="phone" />)
    const wa = screen.getByRole('link', { name: /^whatsapp$/i })
    expect(wa.getAttribute('href')).toBe(`https://wa.me/51912345678?text=${encodeURIComponent(GREETING)}`)
    expect(screen.getByRole('link', { name: /llamar/i }).getAttribute('href')).toBe('tel:+51912345678')
    expect(screen.getByRole('button', { name: /copiar número/i })).toBeTruthy()
    expect(screen.queryByRole('img', { name: /código QR/i })).toBeNull()
    fireEvent.click(wa)
    expect(base.onWhatsApp).toHaveBeenCalledTimes(1)
  })
})

describe('design review', () => {
  it('#2 opening clears earlier toasts, which would sit unreadable under the backdrop', () => {
    render(<ContactWindow {...base} device="computer" />)
    expect(toastDismiss).toHaveBeenCalled()
  })
  it('#5 an asesor\'s photo beside the line (concept B10); none for an owner', () => {
    const view = render(<ContactWindow {...base} device="computer" personPhotoUrl="https://img/a.webp" />)
    expect(view.container.ownerDocument.querySelector('img[src="https://img/a.webp"]')).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Lucía Paredes' })).toBeTruthy()
    cleanup()
    const v2 = render(<ContactWindow {...base} device="computer" />)
    expect(v2.container.ownerDocument.querySelectorAll('img[src^="https://img/"]').length).toBe(0)
  })
})
