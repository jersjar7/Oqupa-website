// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'

/**
 * NEG-23 — «Imprimir QR» (concept F29): an A4 poster, a sheet of cards, the
 * plain image. The printed QR always points at Oqupa's own site (oqupa.com in
 * a production build), never at the address the page is open at.
 */
vi.mock('qrcode', () => ({ toString: (t: string) => Promise.resolve(`<svg data-t="${t}"></svg>`) }))

import ImprimirQrDialog, { PRINT_ORIGIN, PRINT_FORMATS, QR_PRINT_SWITCH, printedQrText } from '../ImprimirQrDialog'
import { CARDS_PER_SHEET } from '../QrSheets'

const COMPANY = {
  id: 'inmA', name: 'Sol del Norte', slug: 'sol-del-norte', about: '', logoKey: null, coverKey: null,
  districts: [], whatsapp: null, rucVerified: true, sinceYear: 2026, vitrina: { on: true, show: 'todas' as const, seconds: 12 },
}

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  window.print = vi.fn()
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) { this.setAttribute('open', '') }
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) { this.removeAttribute('open') }
})
afterEach(() => { vi.useRealTimers() })

const open = (shortCode = 'abc2def') => render(<ImprimirQrDialog open onClose={() => {}} company={COMPANY} shortCode={shortCode} />)

describe('ImprimirQrDialog', () => {
  it('is behind its own switch, off unless someone turns it on', () => {
    expect(QR_PRINT_SWITCH).toBe('qrPrint')
  })
  it('the three sizes, in Spanish, and «Tu QR no cambia»', () => {
    expect(PRINT_FORMATS.map((f) => f.title)).toEqual(['Cartel A4', 'Tarjeta', 'Solo el QR'])
    open()
    expect(screen.getByText('Tu QR no cambia.')).toBeTruthy()
  })
  it('the printed QR is the short link on Oqupa’s site (staging outside a production build)', () => {
    expect(PRINT_ORIGIN).toBe('https://oqupa-staging.web.app')
    expect(printedQrText('abc2def')).toBe('https://oqupa-staging.web.app/i/abc2def?qr=1')
    expect(printedQrText('abc2def')).not.toContain(window.location.host)
  })
  it('the A4 poster prints alone: its sheet goes to the end of <body> and the browser prints', async () => {
    open()
    await waitFor(() => expect(screen.getByTestId('qr-poster')).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: /Imprimir/ }))
    await waitFor(() => expect(document.getElementById('qr-print-root')).toBeTruthy())
    const root = document.getElementById('qr-print-root')!
    expect(root.parentElement).toBe(document.body)
    expect(root.querySelector('[data-testid="qr-poster"]')).toBeTruthy()
    expect(root.innerHTML).toContain('https://oqupa-staging.web.app/i/abc2def?qr=1')
    expect(root.textContent).toContain('Sol del Norte')
    expect(root.textContent).toContain('Mira todas nuestras propiedades')
    vi.advanceTimersByTime(400)
    expect(window.print).toHaveBeenCalledTimes(1)
    window.dispatchEvent(new Event('afterprint'))
    await waitFor(() => expect(document.getElementById('qr-print-root')).toBeNull())
  })
  it('the cards: ten to an A4', async () => {
    open()
    fireEvent.click(screen.getByText('Tarjeta'))
    fireEvent.click(await screen.findByRole('button', { name: /Imprimir/ }))
    await waitFor(() => expect(document.querySelectorAll('#qr-print-root [data-testid="qr-card"]')).toHaveLength(CARDS_PER_SHEET))
  })
  it('«Solo el QR» downloads the server’s PNG of the same short link', () => {
    open()
    fireEvent.click(screen.getByText('Solo el QR'))
    const a = screen.getByRole('link', { name: /Descargar imagen/ })
    expect(a.getAttribute('href')).toBe('https://oqupa-staging.web.app/qr/i/abc2def.png')
  })
  it('a code that is not a short code shows nothing', () => {
    const { container } = open('../../evil')
    expect(container.innerHTML).toBe('')
  })
})

describe('the card address (design review: never into the cut line)', () => {
  it('short addresses at 8.5 pt on one line; long ones smaller; too long breaks', async () => {
    const { cardAddressStyle } = await import('../QrSheets')
    expect(cardAddressStyle('oqupa.com/sol-del-norte')).toMatchObject({ fontSize: '8.5pt', whiteSpace: 'nowrap' })
    expect(cardAddressStyle('oqupa-staging.web.app/sol-del-norte')).toMatchObject({ fontSize: '6.3pt', whiteSpace: 'nowrap' })
    expect(cardAddressStyle(`oqupa.com/${'x'.repeat(60)}`)).toMatchObject({ fontSize: '6.0pt', whiteSpace: 'normal' })
  })
})
