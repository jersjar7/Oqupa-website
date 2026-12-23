// @vitest-environment jsdom
// PUB-25 — Destacar, our review before paying (concept E13 / E14 / L59 / L60, Web PDF pp. 299-300, 567).
// US$ 4.99 is the TOTAL: «IGV incluido.» under it, no tax line, the same price for a company; the RUC is checked
// against SUNAT's padrón before Stripe; every refusal is our own Spanish.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

const h = vi.hoisted(() => ({
  rate: 3.75 as number | null,
  listing: { data: { listing: { id: 'L1', price: { amount: 96000, currency: 'USD' } }, property: { propertyType: 'casa', operationType: 'venta', location: { distrito: 'Castilla' } } }, isLoading: false } as unknown,
  lookup: vi.fn(),
  start: vi.fn(),
  open: vi.fn(),
  remember: vi.fn(),
}))
vi.mock('@/lib/fxRate', async (orig) => ({
  ...(await orig<typeof import('@/lib/fxRate')>()),
  useFxRate: () => (h.rate ? { usdToPen: h.rate, rateDate: '2026-12-22' } : null),
}))
vi.mock('@/hooks/useListings', () => ({ useListingDetails: () => h.listing }))
vi.mock('@/app/features/inmobiliaria/services/inmobiliariaService', () => ({ lookupRuc: (...a: unknown[]) => h.lookup(...a), warmRucLookup: vi.fn() }))
vi.mock('../destacarService', async (orig) => ({
  ...(await orig<typeof import('../destacarService')>()),
  startDestacarCheckout: (...a: unknown[]) => h.start(...a),
  openDestacarPage: (u: string) => h.open(u),
  rememberPendingDestacar: (id: string) => h.remember(id),
}))

import DestacarReview from '../DestacarReview'

const VALID_RUC = '20123456786' // passes the check digit
const open = (onClose = vi.fn()) => { HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true }; return { onClose, ...render(<MemoryRouter><DestacarReview listingId="L1" onClose={onClose} /></MemoryRouter>) } }

describe('Destacar · revisar y pagar (E13)', () => {
  beforeEach(() => { cleanup(); h.rate = 3.75; h.lookup.mockReset(); h.start.mockReset(); h.open.mockReset(); h.remember.mockReset(); HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false } })

  it('shows what Destacar does and the one price: US$ 4.99, aprox. S/. 18.70, IGV incluido.', () => {
    open()
    expect(screen.getByRole('heading', { name: 'Destacar tu casa' })).toBeTruthy()
    expect(screen.getByText('Casa en Castilla · US$ 96,000')).toBeTruthy()
    expect(screen.getByText('El pin de tu casa se ve dorado, con una estrella')).toBeTruthy()
    expect(screen.getByText('Aparece con la etiqueta DESTACADO en las listas')).toBeTruthy()
    expect(screen.getByText('Dura 30 días. No se renueva solo')).toBeTruthy()
    expect(screen.getByText('30 días · un solo pago')).toBeTruthy()
    expect(screen.getByText('US$ 4.99')).toBeTruthy()
    expect(screen.getByText(/aprox\. S\/\. 18\.70/)).toBeTruthy()
    expect(screen.getByText('IGV incluido.')).toBeTruthy()
  })

  it('adds no tax line, no promise of results and no other amount', () => {
    const { container } = open()
    const text = container.ownerDocument.body.textContent ?? ''
    expect(text).not.toMatch(/IVA|impuesto|subtotal|\+ ?IGV|sin IGV|18 ?%|0\.76/i)
    expect(text).not.toMatch(/resultados|garantiz|vendas|más visitas/i)
    expect((text.match(/US\$ ?[\d,.]+/g) ?? []).sort()).toEqual(['US$ 4.99', 'US$ 96,000']) // the price and the property's own, nothing else
  })

  it('with no stored rate there is no soles line, and the price is still US$ 4.99', () => {
    h.rate = null
    open()
    expect(screen.getByText('US$ 4.99')).toBeTruthy()
    expect(screen.queryByText(/aprox/)).toBeNull()
  })

  it('«Compro para mi empresa» starts unchecked, and CONTINUAR AL PAGO opens Stripe for a person (no RUC sent)', async () => {
    h.start.mockResolvedValue({ ok: true, url: 'https://checkout.stripe.com/c/pay/cs_1' })
    open()
    const box = screen.getByRole('checkbox', { name: 'Compro para mi empresa' })
    expect(box.getAttribute('aria-checked')).toBe('false')
    expect(screen.getByText('· con RUC')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /continuar al pago/i }))
    await waitFor(() => expect(h.open).toHaveBeenCalledWith('https://checkout.stripe.com/c/pay/cs_1'))
    expect(h.start).toHaveBeenCalledWith({ listingId: 'L1', buyerRuc: undefined })
    expect(h.remember).toHaveBeenCalledWith('L1')
  })

  it('has the footer: Pago seguro con Stripe and the Libro de Reclamaciones link', () => {
    open()
    expect(screen.getByText(/Pago seguro con Stripe/)).toBeTruthy()
    expect((screen.getByRole('link', { name: /libro de reclamaciones/i }) as HTMLAnchorElement).getAttribute('href')).toBe('/libro-de-reclamaciones')
  })

  it('shows a refusal in our words and lets her try again', async () => {
    h.start.mockResolvedValue({ ok: false, reason: 'capFull', message: 'Ya tienes 3 propiedades destacadas a la vez, el máximo. Podrás destacar otra cuando termine una.' })
    open()
    fireEvent.click(screen.getByRole('button', { name: /continuar al pago/i }))
    expect((await screen.findByRole('alert')).textContent).toContain('Ya tienes 3 propiedades destacadas a la vez')
    expect((screen.getByRole('button', { name: /continuar al pago/i }) as HTMLButtonElement).disabled).toBe(false)
    expect(h.open).not.toHaveBeenCalled()
  })

  it('ignores a second tap while Stripe\'s page opens', async () => {
    let done: (v: unknown) => void = () => {}
    h.start.mockReturnValue(new Promise((r) => { done = r }))
    open()
    const b = screen.getByRole('button', { name: /continuar al pago/i })
    fireEvent.click(b); fireEvent.click(b)
    expect(h.start).toHaveBeenCalledTimes(1)
    done({ ok: true, url: 'https://checkout.stripe.com/x' })
    await waitFor(() => expect(h.open).toHaveBeenCalled())
  })

  it('the ×/Cerrar button closes it', () => {
    const { onClose } = open()
    fireEvent.click(screen.getAllByRole('button', { name: 'Cerrar' })[0]!)
    expect(onClose).toHaveBeenCalled()
  })
})

describe('Destacar · compro para mi empresa (E14)', () => {
  beforeEach(() => { cleanup(); h.rate = 3.75; h.lookup.mockReset(); h.start.mockReset(); h.open.mockReset(); h.remember.mockReset() })
  const tick = () => fireEvent.click(screen.getByRole('checkbox', { name: 'Compro para mi empresa' }))
  const type = (v: string) => fireEvent.change(screen.getByLabelText('RUC'), { target: { value: v } })

  it('ticking it asks for the RUC; the price stays US$ 4.99 and the line says the RUC goes on the receipt', () => {
    open(); tick()
    expect(screen.getByLabelText('RUC')).toBeTruthy()
    expect(screen.getByText('US$ 4.99')).toBeTruthy()
    expect(screen.getByText('IGV incluido. El RUC va en tu recibo')).toBeTruthy()
    expect((screen.getByRole('button', { name: /continuar al pago/i }) as HTMLButtonElement).getAttribute('aria-disabled')).toBe('true')
  })

  it('checks the RUC against SUNAT once it passes the check digit, and shows the name under it', async () => {
    h.lookup.mockResolvedValue({ state: 'found', ruc: VALID_RUC, legalName: 'SILVA PAREDES CARMEN', estado: 'ACTIVO', condicion: 'HABIDO', active: true, habido: true, goodStanding: true })
    open(); tick(); type(VALID_RUC)
    expect(await screen.findByText('SILVA PAREDES CARMEN')).toBeTruthy()
    expect(h.lookup).toHaveBeenCalledTimes(1)
    expect(h.lookup).toHaveBeenCalledWith(VALID_RUC)
    expect(screen.getByLabelText('RUC verificado')).toBeTruthy()
    expect(screen.getByText('Te enviamos el recibo con tu RUC.')).toBeTruthy()
  })

  it('sends the verified RUC to the server when she continues', async () => {
    h.lookup.mockResolvedValue({ state: 'found', ruc: VALID_RUC, legalName: 'X SAC', estado: 'ACTIVO', condicion: 'HABIDO', active: true, habido: true, goodStanding: true })
    h.start.mockResolvedValue({ ok: true, url: 'https://checkout.stripe.com/c/1' })
    open(); tick(); type(VALID_RUC)
    await screen.findByText('X SAC')
    fireEvent.click(screen.getByRole('button', { name: /continuar al pago/i }))
    await waitFor(() => expect(h.start).toHaveBeenCalledWith({ listingId: 'L1', buyerRuc: VALID_RUC }))
  })

  it('does not ask SUNAT for a RUC whose check digit is wrong, and says so', () => {
    open(); tick(); type('20123456787')
    expect(h.lookup).not.toHaveBeenCalled()
    expect(screen.getByText('El RUC no es válido. Revisa los 11 números.')).toBeTruthy()
  })

  it('keeps only digits, at most 11', () => {
    h.lookup.mockReturnValue(new Promise(() => {}))
    open(); tick(); type('2012-345 6786999')
    expect((screen.getByLabelText('RUC') as HTMLInputElement).value).toBe('20123456786')
  })

  it.each([
    [{ state: 'not_found' }, 'No encontramos este RUC en SUNAT. Revisa el número.'],
    [{ state: 'found', ruc: VALID_RUC, legalName: 'X', estado: 'BAJA', condicion: 'HABIDO', active: false, habido: true, goodStanding: false }, 'Ese RUC no está activo en la SUNAT.'],
    [{ state: 'unavailable', reason: 'error' }, 'No pudimos revisar el RUC ahora. Inténtalo en unos minutos.'],
  ])('a padrón answer of %j says %s and does not let her pay', async (answer, line) => {
    h.lookup.mockResolvedValue(answer)
    open(); tick(); type(VALID_RUC)
    expect(await screen.findByText(line)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /continuar al pago/i }))
    expect(h.start).not.toHaveBeenCalled()
  })

  it('unticking goes back to the person\'s price and sends no RUC', async () => {
    h.lookup.mockResolvedValue({ state: 'found', ruc: VALID_RUC, legalName: 'X SAC', estado: 'ACTIVO', condicion: 'HABIDO', active: true, habido: true, goodStanding: true })
    h.start.mockResolvedValue({ ok: true, url: 'https://checkout.stripe.com/c/1' })
    open(); tick(); type(VALID_RUC); await screen.findByText('X SAC'); tick()
    expect(screen.queryByLabelText('RUC')).toBeNull()
    expect(screen.getByText('IGV incluido.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /continuar al pago/i }))
    await waitFor(() => expect(h.start).toHaveBeenCalledWith({ listingId: 'L1', buyerRuc: undefined }))
  })

  it('a refusal by the server about the RUC shows in our words under the field area', async () => {
    h.lookup.mockResolvedValue({ state: 'found', ruc: VALID_RUC, legalName: 'X SAC', estado: 'ACTIVO', condicion: 'HABIDO', active: true, habido: true, goodStanding: true })
    h.start.mockResolvedValue({ ok: false, reason: 'rucNotActive', message: 'Ese RUC no está activo en la SUNAT.' })
    open(); tick(); type(VALID_RUC); await screen.findByText('X SAC')
    fireEvent.click(screen.getByRole('button', { name: /continuar al pago/i }))
    expect(within(await screen.findByRole('alert')).getByText('Ese RUC no está activo en la SUNAT.')).toBeTruthy()
  })
})
