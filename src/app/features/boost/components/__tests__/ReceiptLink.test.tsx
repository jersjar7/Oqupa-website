// @vitest-environment jsdom
// DISC-36b — «Recibo» in a Pagos row: opens the returned address in a new tab, hides where the server says there is none,
// says "try later" in our Spanish where it could not ask.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react'

const h = vi.hoisted(() => ({ fetch: vi.fn(), toast: { error: vi.fn() } }))
vi.mock('sonner', () => ({ toast: h.toast }))
vi.mock('../../lib/paymentReceipt', async (orig) => ({ ...(await orig<typeof import('../../lib/paymentReceipt')>()), fetchReceiptUrl: h.fetch }))

import ReceiptLink from '../ReceiptLink'
import { receiptRefusal } from '../../lib/paymentReceipt'

const tab = { location: { href: '' }, opener: {} as unknown, close: vi.fn() }
beforeEach(() => {
  h.fetch.mockReset(); h.toast.error.mockReset(); tab.location.href = ''; tab.opener = {}; tab.close.mockReset()
  vi.spyOn(window, 'open').mockReturnValue(tab as unknown as Window)
})
afterEach(() => { cleanup(); vi.restoreAllMocks() })

describe('ReceiptLink', () => {
  it('opens a tab at once (so the browser allows it), then points it at the returned address', async () => {
    h.fetch.mockResolvedValue('https://pay.stripe.com/r')
    render(<ReceiptLink paymentId="p1" label="Recibo" className="x" />)
    fireEvent.click(screen.getByRole('button', { name: 'Recibo' }))
    expect(window.open).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(tab.location.href).toBe('https://pay.stripe.com/r'))
    expect(tab.opener).toBeNull()
    expect(h.fetch).toHaveBeenCalledWith('p1')
  })
  it('where the server says there is none, the link goes away and the blank tab closes', async () => {
    h.fetch.mockRejectedValue(receiptRefusal({ code: 'functions/failed-precondition', details: { reason: 'noReceipt' } }))
    render(<ReceiptLink paymentId="p1" label="Recibo" className="x" />)
    fireEvent.click(screen.getByRole('button', { name: 'Recibo' }))
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Recibo' })).toBeNull())
    expect(tab.close).toHaveBeenCalled()
    expect(h.toast.error).not.toHaveBeenCalled()
  })
  it('when it could not ask, the link stays, the tab closes and our Spanish says try later', async () => {
    h.fetch.mockRejectedValue(receiptRefusal(new Error('Network sk_live_1')))
    render(<ReceiptLink paymentId="p1" label="Recibo PDF" className="x" />)
    fireEvent.click(screen.getByRole('button', { name: 'Recibo PDF' }))
    await waitFor(() => expect(h.toast.error).toHaveBeenCalledWith('No pudimos abrir el recibo ahora. Inténtalo en unos minutos.'))
    expect(screen.getByRole('button', { name: 'Recibo PDF' })).toBeTruthy()
    expect(tab.close).toHaveBeenCalled()
  })
  it('a second tap while it asks does nothing', async () => {
    let done: (u: string) => void = () => {}
    h.fetch.mockReturnValue(new Promise<string>((r) => { done = r }))
    render(<ReceiptLink paymentId="p1" label="Recibo" className="x" />)
    const b = screen.getByRole('button', { name: 'Recibo' })
    fireEvent.click(b); fireEvent.click(b)
    expect(h.fetch).toHaveBeenCalledTimes(1)
    done('https://pay.stripe.com/r')
    await waitFor(() => expect(tab.location.href).toBe('https://pay.stripe.com/r'))
  })
  it('if the browser blocked the new tab it opens the address in the same way after the answer', async () => {
    ;(window.open as unknown as ReturnType<typeof vi.fn>).mockReturnValueOnce(null).mockReturnValue(tab)
    h.fetch.mockResolvedValue('https://pay.stripe.com/r')
    render(<ReceiptLink paymentId="p1" label="Recibo" className="x" />)
    fireEvent.click(screen.getByRole('button', { name: 'Recibo' }))
    await waitFor(() => expect(window.open).toHaveBeenCalledWith('https://pay.stripe.com/r', '_blank', 'noopener'))
  })
})
