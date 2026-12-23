// @vitest-environment jsdom
// STU-L2 — Comprar créditos (V26 / V31) and the drawn result strips (V34): sizes only from the server, «US$ —» without a
// price, one request id for a double click, our words for each refusal, and «Listo» only when the server says done.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor, within, act } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

const h = vi.hoisted(() => ({ rate: 3.75 as number | null, catalog: vi.fn(), start: vi.fn(), open: vi.fn(), purchase: vi.fn() }))
vi.mock('@/lib/fxRate', async (orig) => ({ ...(await orig<typeof import('@/lib/fxRate')>()), useFxRate: () => (h.rate ? { usdToPen: h.rate, rateDate: '2026-12-22' } : null) }))
vi.mock('../studioCreditsService', async (orig) => ({
  ...(await orig<typeof import('../studioCreditsService')>()),
  readCatalog: (...a: unknown[]) => h.catalog(...a),
  startStudioCreditsCheckout: (...a: unknown[]) => h.start(...a),
  openStudioCreditsPage: (u: string) => h.open(u),
  readPurchase: (...a: unknown[]) => h.purchase(...a),
}))

import ComprarPage from '../pages/ComprarPage'

const PKGS = [{ id: 'a', credits: 11, priceUsdCents: null }, { id: 'b', credits: 77, priceUsdCents: null }, { id: 'c', credits: 222, priceUsdCents: null }]
const show = (url = '/app/estudio/comprar') => render(<MemoryRouter initialEntries={[url]}><ComprarPage accountKey="u1" /></MemoryRouter>)

describe('Comprar créditos', () => {
  beforeEach(() => { cleanup(); h.rate = 3.75; h.catalog.mockReset(); h.start.mockReset(); h.open.mockReset(); h.purchase.mockReset(); h.catalog.mockResolvedValue({ ok: true, packages: PKGS, balance: null }) })
  afterEach(() => { vi.useRealTimers() })

  it('draws the title, the way back to Tu saldo, and the packages the server sent (no size is written in the screen)', async () => {
    show()
    expect(await screen.findAllByTestId('package')).toHaveLength(3)
    expect(screen.getByRole('heading', { name: 'Comprar créditos' })).toBeTruthy()
    expect(screen.getByText('Elige un paquete. Los créditos que compras se suman a tu saldo.')).toBeTruthy()
    expect(screen.getByRole('link', { name: /Tu saldo/ }).getAttribute('href')).toBe('/app/estudio/saldo')
    const sizes = screen.getAllByTestId('package').map((p) => p.textContent)
    expect(sizes[0]).toContain('11'); expect(sizes[1]).toContain('77'); expect(sizes[2]).toContain('222')
    expect(sizes.join('')).not.toMatch(/\b(20|60|150)\b/)
  })

  it('starts with the middle package chosen (green border) and moves the choice', async () => {
    show()
    const cards = await screen.findAllByTestId('package')
    expect(cards.map((c) => c.getAttribute('data-selected'))).toEqual(['false', 'true', 'false'])
    expect(cards[1]!.className).toContain('border-secondary')
    fireEvent.click(within(cards[2]!).getByRole('radio'))
    expect(screen.getAllByTestId('package').map((c) => c.getAttribute('data-selected'))).toEqual(['false', 'false', 'true'])
    expect(screen.getByText(/222 créditos · un solo pago/)).toBeTruthy()
  })

  it('reads «US$ —» and «aprox. S/ —» while the server sends no price', async () => {
    show()
    await screen.findAllByTestId('package')
    expect(screen.getAllByText('US$ —').length).toBeGreaterThanOrEqual(3)
    expect(screen.getAllByText('aprox. S/ —')).toHaveLength(3)
    expect(screen.getByText(/US\$ — · Pagas con tarjeta\./)).toBeTruthy()
  })

  it('shows the server\'s price and the soles from the stored rate', async () => {
    h.catalog.mockResolvedValue({ ok: true, packages: [{ id: 'a', credits: 5, priceUsdCents: 499 }], balance: null })
    show()
    await screen.findAllByTestId('package')
    expect(screen.getAllByText('US$ 4.99').length).toBeGreaterThan(0)
    expect(screen.getByText('aprox. S/. 18.70')).toBeTruthy()
  })

  it('has the secure-payment line with the Libro de Reclamaciones', async () => {
    show()
    await screen.findAllByTestId('package')
    expect(screen.getByText(/Pago seguro con Stripe/)).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Libro de Reclamaciones' }).getAttribute('href')).toBe('/libro-de-reclamaciones')
  })

  it('a double click sends one request id and opens Stripe\'s page', async () => {
    let finish: (v: unknown) => void = () => {}
    h.start.mockImplementation(() => new Promise((r) => { finish = r }))
    show()
    await screen.findAllByTestId('package')
    const btn = screen.getByRole('button', { name: /Continuar al pago/i })
    fireEvent.click(btn); fireEvent.click(btn)
    expect(h.start).toHaveBeenCalledTimes(1)
    expect(h.start.mock.calls[0]![0]).toMatchObject({ packageId: 'b', accountKey: 'u1' })
    expect(typeof h.start.mock.calls[0]![0].requestId).toBe('string')
    await act(async () => { finish({ ok: true, url: 'https://checkout.stripe.com/x', paymentId: 'p' }) })
    expect(h.open).toHaveBeenCalledWith('https://checkout.stripe.com/x')
  })

  it('after a refusal shows our sentence and a retry is a NEW request; a retry before any failure was the same', async () => {
    h.start.mockResolvedValueOnce({ ok: false, reason: 'velocity', message: 'Por ahora no puedes comprar más créditos hoy.' }).mockResolvedValue({ ok: true, url: 'https://checkout.stripe.com/x', paymentId: 'p' })
    show()
    await screen.findAllByTestId('package')
    fireEvent.click(screen.getByRole('button', { name: /Continuar al pago/i }))
    expect(await screen.findByText('Por ahora no puedes comprar más créditos hoy.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Continuar al pago/i }))
    await waitFor(() => expect(h.start).toHaveBeenCalledTimes(2))
    expect(h.start.mock.calls[1]![0].requestId).not.toBe(h.start.mock.calls[0]![0].requestId)
  })

  it('says it could not load the packages, with a retry', async () => {
    h.catalog.mockResolvedValueOnce({ ok: false, reason: 'error', message: 'x' })
    show()
    expect(await screen.findByText(/No pudimos cargar los paquetes/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect((await screen.findAllByTestId('package')).length).toBe(3)
  })

  describe('after Stripe', () => {
    it('«Estamos confirmando tu pago…» is not «Listo»: the redirect alone claims nothing', async () => {
      h.purchase.mockResolvedValue({ ok: true, purchase: { status: 'confirming', credits: 0 } })
      show('/app/estudio/comprar?compra=ok&pago=pay1')
      expect(await screen.findByText('Estamos confirmando tu pago…')).toBeTruthy()
      expect(screen.queryByText(/^Listo/)).toBeNull()
      expect(h.purchase).toHaveBeenCalledWith('u1', 'pay1')
    })

    it('shows «Listo: se sumaron 60 créditos a tu saldo.» with «Ver saldo», the credits from the server', async () => {
      h.purchase.mockResolvedValue({ ok: true, purchase: { status: 'done', credits: 60 } })
      show('/app/estudio/comprar?compra=ok&pago=pay1')
      expect(await screen.findByText('Listo: se sumaron 60 créditos a tu saldo.')).toBeTruthy()
      expect(screen.getByRole('link', { name: 'Ver saldo' }).getAttribute('href')).toBe('/app/estudio/saldo')
    })

    it('shows «El pago no se completó…» with «Reintentar» when the server says failed, and Reintentar clears it', async () => {
      h.purchase.mockResolvedValue({ ok: true, purchase: { status: 'failed', credits: 0 } })
      show('/app/estudio/comprar?compra=ok&pago=pay1')
      expect(await screen.findByText('El pago no se completó. Puedes intentarlo de nuevo.')).toBeTruthy()
      fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
      await waitFor(() => expect(screen.queryByText(/El pago no se completó/)).toBeNull())
    })

    it('a cancelled return shows the failed strip without asking the server', async () => {
      show('/app/estudio/comprar?compra=cancelado')
      expect(await screen.findByText('El pago no se completó. Puedes intentarlo de nuevo.')).toBeTruthy()
      expect(h.purchase).not.toHaveBeenCalled()
    })

    it('polls every 3 s while confirming and goes to Listo when the server says done', async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true })
      h.purchase.mockResolvedValueOnce({ ok: true, purchase: { status: 'confirming', credits: 0 } }).mockResolvedValue({ ok: true, purchase: { status: 'done', credits: 20 } })
      show('/app/estudio/comprar?compra=ok&pago=pay1')
      await screen.findByText('Estamos confirmando tu pago…')
      expect(h.purchase).toHaveBeenCalledTimes(1)
      await act(async () => { await vi.advanceTimersByTimeAsync(3000) })
      expect(await screen.findByText('Listo: se sumaron 20 créditos a tu saldo.')).toBeTruthy()
      expect(h.purchase).toHaveBeenCalledTimes(2)
    })

    it('no strip without a payment id', async () => {
      show('/app/estudio/comprar?compra=ok')
      await screen.findAllByTestId('package')
      expect(screen.queryByText('Estamos confirmando tu pago…')).toBeNull()
      expect(h.purchase).not.toHaveBeenCalled()
    })
  })
})
