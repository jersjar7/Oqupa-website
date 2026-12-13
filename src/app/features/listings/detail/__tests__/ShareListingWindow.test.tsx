// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'

const { shareListingMock, copyTextMock } = vi.hoisted(() => ({ shareListingMock: vi.fn(), copyTextMock: vi.fn() }))
vi.mock('@/lib/analytics', () => ({ AnalyticsLogger: { shareListing: shareListingMock } }))
vi.mock('@/app/features/share/shareKit', async (orig) => ({
  ...(await orig<typeof import('@/app/features/share/shareKit')>()),
  copyText: copyTextMock,
}))

import ShareListingWindow from '../ShareListingWindow'

beforeEach(() => {
  vi.clearAllMocks()
  // jsdom has no <dialog> methods.
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) { this.setAttribute('open', '') }
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) { this.removeAttribute('open') }
})

function open() {
  return render(
    <ShareListingWindow
      isOpen
      onClose={() => {}}
      listingId="listing_1"
      operationType="venta"
      title="Casa en Los Ejidos"
      price="US$ 182,000"
      photoUrl="https://images.example/p.webp"
      origin="https://oqupa.com"
    />,
  )
}

describe('Compartir on a computer (w-x-share)', () => {
  it('shows the listing, its link and COPIAR, WhatsApp and Correo — nothing else', () => {
    open()
    expect(screen.getByText('Compartir')).toBeTruthy()
    expect(screen.getByText('Casa en Los Ejidos')).toBeTruthy()
    expect(screen.getByText('US$ 182,000')).toBeTruthy()
    const field = screen.getByRole('textbox', { name: 'Enlace de la propiedad' }) as HTMLInputElement
    // Shown as a person reads it; COPIAR copies the whole link.
    expect(field.value).toBe('oqupa.com/property/listing_1?utm_source=share&utm_medium=web&utm_content=copy')
    expect(field.readOnly).toBe(true)
    expect(screen.getByRole('button', { name: /copiar/i })).toBeTruthy()
    expect(screen.getByRole('link', { name: /whatsapp/i })).toBeTruthy()
    expect(screen.getByRole('link', { name: /correo/i })).toBeTruthy()
  })

  it('COPIAR copies the copy-tagged link and says so', async () => {
    copyTextMock.mockResolvedValue(true)
    open()
    fireEvent.click(screen.getByRole('button', { name: /copiar/i }))
    await waitFor(() => expect(screen.getByRole('button', { name: /copiado/i })).toBeTruthy())
    expect(copyTextMock).toHaveBeenCalledWith('https://oqupa.com/property/listing_1?utm_source=share&utm_medium=web&utm_content=copy')
    expect(shareListingMock).toHaveBeenCalledWith('listing_1', 'venta', 'clipboard')
  })

  it('a refused clipboard says to copy it by hand', async () => {
    copyTextMock.mockResolvedValue(false)
    open()
    fireEvent.click(screen.getByRole('button', { name: /copiar/i }))
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('No pudimos copiar. Selecciona el enlace y cópialo.'))
  })

  it('WhatsApp opens wa.me with no number, the text and the whatsapp-tagged link, in a new tab', () => {
    open()
    const wa = screen.getByRole('link', { name: /whatsapp/i }) as HTMLAnchorElement
    expect(wa.target).toBe('_blank')
    expect(wa.rel).toContain('noopener')
    const url = new URL(wa.href)
    expect(url.origin + url.pathname).toBe('https://wa.me/')
    expect(url.searchParams.get('text')).toBe(
      'Casa en Los Ejidos · US$ 182,000\nhttps://oqupa.com/property/listing_1?utm_source=share&utm_medium=web&utm_content=whatsapp',
    )
    fireEvent.click(wa)
    expect(shareListingMock).toHaveBeenCalledWith('listing_1', 'venta', 'whatsapp')
  })

  it('Correo opens the mail app with the email-tagged link', () => {
    open()
    const mail = screen.getByRole('link', { name: /correo/i }) as HTMLAnchorElement
    expect(mail.href).toBe(
      'mailto:?subject=Casa%20en%20Los%20Ejidos%20%C2%B7%20Oqupa&body=https%3A%2F%2Foqupa.com%2Fproperty%2Flisting_1%3Futm_source%3Dshare%26utm_medium%3Dweb%26utm_content%3Demail',
    )
    fireEvent.click(mail)
    expect(shareListingMock).toHaveBeenCalledWith('listing_1', 'venta', 'email')
  })
})
