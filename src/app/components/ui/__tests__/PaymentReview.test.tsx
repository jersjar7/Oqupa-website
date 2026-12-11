// @vitest-environment jsdom
//
// UI-03b paying on the web (board b-w-payment): the visual review block only.
// ADR-072/077: one US$ price, the soles beside it ("aprox. S/"), the total
// with IGV included; Stripe adds nothing at checkout. No Stripe calls here.
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import {
  approxSoles, formatUsd, usdWithSoles, PriceCard, CompanyPurchase, PayButton, PaymentResult,
} from '../PaymentReview'

afterEach(cleanup)

describe('money words', () => {
  it('Destacar: US$ 4.99 · aprox. S/ 18.70 (ADR-072 #4, rate 3.75)', () => {
    expect(formatUsd(4.99)).toBe('US$ 4.99')
    expect(approxSoles(4.99)).toBe('aprox. S/ 18.70')
    expect(usdWithSoles(4.99)).toBe('US$ 4.99 · aprox. S/ 18.70')
  })
  it('thousands keep a comma', () => {
    expect(formatUsd(1234.5)).toBe('US$ 1,234.50')
    expect(approxSoles(1000)).toBe('aprox. S/ 3,750.00')
  })
})

describe('PriceCard', () => {
  it('shows the US$ price, the period, the soles beside it and the IGV line', () => {
    render(<PriceCard usd={4.99} note="IGV incluido" />)
    expect(screen.getByText('US$ 4.99')).toBeTruthy()
    expect(screen.getByText('aprox. S/ 18.70')).toBeTruthy()
    expect(screen.getByText('IGV incluido')).toBeTruthy()
  })
  it('a monthly plan says "al mes"; a first payment shows "Hoy pagas" with its soles', () => {
    render(<PriceCard usd={29.95} period="al mes" today={28.98} />)
    expect(screen.getByText('al mes')).toBeTruthy()
    expect(screen.getByText('Hoy pagas US$ 28.98')).toBeTruthy()
    expect(screen.getByText('aprox. S/ 108.70')).toBeTruthy()
  })
  it('the price is Roboto Serif Regular — never bold', () => {
    render(<PriceCard usd={4.99} />)
    const price = screen.getByText('US$ 4.99')
    expect(price.className).toMatch(/\bfont-serif\b/)
    expect(price.className).toMatch(/\bfont-normal\b/)
  })
})

describe('CompanyPurchase', () => {
  it('unticked: the price with soles and "IGV incluido."', () => {
    render(<CompanyPurchase usd={4.99} checked={false} onCheckedChange={vi.fn()} ruc="" onRucChange={vi.fn()} rucStatus="idle" />)
    const box = screen.getByRole('checkbox', { name: 'Compro para mi empresa' })
    expect(box.getAttribute('aria-checked')).toBe('false')
    expect(screen.getByText(/US\$ 4\.99 · aprox\. S\/ 18\.70/)).toBeTruthy()
    expect(screen.getByText(/IGV incluido\./)).toBeTruthy()
    expect(screen.queryByLabelText('RUC')).toBeNull()
  })

  it('ticking asks for the RUC', () => {
    const onCheckedChange = vi.fn()
    render(<CompanyPurchase usd={4.99} checked={false} onCheckedChange={onCheckedChange} ruc="" onRucChange={vi.fn()} rucStatus="idle" />)
    fireEvent.click(screen.getByRole('checkbox', { name: 'Compro para mi empresa' }))
    expect(onCheckedChange).toHaveBeenCalledWith(true)
  })

  it('RUC found: a check, the company name, the same total with IGV included, and the crédito fiscal line (ADR-077)', () => {
    render(<CompanyPurchase usd={4.99} checked onCheckedChange={vi.fn()} ruc="20601234567" onRucChange={vi.fn()} rucStatus="found" companyName="SOL DEL NORTE INMOBILIARIA S.A.C." />)
    expect((screen.getByLabelText('RUC') as HTMLInputElement).value).toBe('20601234567')
    expect(screen.getByText('SOL DEL NORTE INMOBILIARIA S.A.C.')).toBeTruthy()
    expect(screen.getByText(/US\$ 4\.99 · aprox\. S\/ 18\.70/)).toBeTruthy()
    expect(screen.getByText(/IGV incluido\./)).toBeTruthy()
    expect(screen.getByText('Tu comprobante sirve para tu crédito fiscal.')).toBeTruthy()
    expect(screen.getByTestId('ruc-found')).toBeTruthy()
  })

  it('RUC not found: the field turns red and says so', () => {
    render(<CompanyPurchase usd={4.99} checked onCheckedChange={vi.fn()} ruc="20609999999" onRucChange={vi.fn()} rucStatus="not-found" />)
    const field = screen.getByLabelText('RUC')
    expect(field.getAttribute('aria-invalid')).toBe('true')
    expect(screen.getByText('No encontramos ese RUC.')).toBeTruthy()
  })

  it('the RUC field takes digits only, at most 11', () => {
    const onRucChange = vi.fn()
    render(<CompanyPurchase usd={4.99} checked onCheckedChange={vi.fn()} ruc="" onRucChange={onRucChange} rucStatus="idle" />)
    fireEvent.change(screen.getByLabelText('RUC'), { target: { value: '20-6012 345678 99' } })
    expect(onRucChange).toHaveBeenLastCalledWith('20601234567')
  })
})

describe('no price ever claims IGV is left out (ADR-077: every price includes it)', () => {
  it('in any state of the block', () => {
    const { container } = render(<>
      <PriceCard usd={4.99} note="IGV incluido" />
      <PriceCard usd={29.95} period="al mes" today={28.98} />
      <CompanyPurchase usd={4.99} checked={false} onCheckedChange={vi.fn()} ruc="" onRucChange={vi.fn()} rucStatus="idle" />
      <CompanyPurchase usd={4.99} checked onCheckedChange={vi.fn()} ruc="20601234567" onRucChange={vi.fn()} rucStatus="found" companyName="SOL DEL NORTE INMOBILIARIA S.A.C." />
      <CompanyPurchase usd={4.99} checked onCheckedChange={vi.fn()} ruc="20609999999" onRucChange={vi.fn()} rucStatus="not-found" />
    </>)
    expect(container.textContent).not.toMatch(/sin IGV|no se suma IGV/i)
  })

  it('nor on the /components page\'s examples', async () => {
    const { readFileSync } = await import('node:fs')
    const { resolve } = await import('node:path')
    const page = readFileSync(resolve(__dirname, '../../../../pages/componentsDemo/LibraryTwo.tsx'), 'utf8')
    expect(page).not.toMatch(/sin IGV|no se suma IGV/i)
  })
})

describe('PayButton', () => {
  it('ready: "Continuar al pago" with a lock; one click calls once', () => {
    const onClick = vi.fn()
    render(<PayButton onClick={onClick} />)
    const b = screen.getByRole('button', { name: 'Continuar al pago' })
    fireEvent.click(b)
    expect(onClick).toHaveBeenCalledTimes(1)
    expect(b.querySelector('[data-lock]')).toBeTruthy()
  })
  it('RUC not valid: muted with the reason under it, clicks ignored', () => {
    const onClick = vi.fn()
    render(<PayButton onClick={onClick} disabledReason="Revisa tu RUC para continuar" />)
    const b = screen.getByRole('button', { name: 'Continuar al pago' })
    expect(b.getAttribute('aria-disabled')).toBe('true')
    expect(screen.getByText('Revisa tu RUC para continuar')).toBeTruthy()
    fireEvent.click(b)
    expect(onClick).not.toHaveBeenCalled()
  })
  it('opening Stripe: busy, says so, ignores further clicks (one click, one charge)', () => {
    const onClick = vi.fn()
    render(<PayButton onClick={onClick} opening />)
    const b = screen.getByRole('button', { name: 'Continuar al pago' })
    expect(b.getAttribute('aria-busy')).toBe('true')
    expect(screen.getByText('Abriendo el pago seguro…')).toBeTruthy()
    fireEvent.click(b)
    expect(onClick).not.toHaveBeenCalled()
  })
})

describe('PaymentResult', () => {
  it('paid: the green check and the title', () => {
    render(<PaymentResult status="paid" title="Tu plan está activo" />)
    expect(screen.getByText('Tu plan está activo')).toBeTruthy()
    expect(screen.getByRole('status')).toBeTruthy()
  })
  it('cancelled: a quiet line, no error, and the way back to pay', () => {
    const onRetry = vi.fn()
    render(<PaymentResult status="cancelled" onRetry={onRetry} />)
    expect(screen.getByText('Volviste sin pagar. No te cobramos nada.')).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Continuar al pago' }))
    expect(onRetry).toHaveBeenCalled()
  })
})
