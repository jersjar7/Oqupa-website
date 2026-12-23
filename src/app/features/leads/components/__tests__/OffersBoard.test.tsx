// @vitest-environment jsdom
// NEG-34: Oportunidades — list and offer side by side, the allowance, Enviado.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

const mutate = vi.hoisted(() => vi.fn())
vi.mock('@/hooks/useRealtorLeads', () => ({ useClaimLead: () => ({ mutate, isPending: false }) }))
vi.mock('@/stores/authStore', () => ({
  useAuthStore: (sel: (s: unknown) => unknown) => sel({ user: { id: 'jorge', name: 'Jorge', contactInfo: { whatsappPhoneNumber: '+51999' } } }),
}))

import OffersBoard from '../OffersBoard'
import AllowanceCard from '../AllowanceCard'
import { allowanceOf } from '../../lib/leadsAllowance'
import type { ListingWithProperty } from '@/types/explore'

const entry = (id: string, count: number, op = 'venta'): ListingWithProperty => ({
  listing: {
    id, ownerId: 'o-' + id, price: { amount: 96000, currency: 'USD' }, maxRealtors: 3, currentClaimsCount: count,
    publishedAt: new Date(Date.now() - 5 * 3600_000), createdAt: new Date(),
  },
  property: {
    id: 'p-' + id, operationType: op, propertyType: 'casa', media: { propertyPhotoUrls: [] },
    location: { distrito: 'Castilla', provincia: 'Piura' }, specs: { bedroomCount: 3, bathroomCount: 2, totalAreaInSquareMeters: 160 },
  },
} as unknown as ListingWithProperty)

const team = (used: number) => allowanceOf({ scope: 'team', name: 'Sol del Norte', used, limit: 5, month: '2026-12' })
const own = (used: number) => allowanceOf({ scope: 'asesor', name: 'Tú', used, limit: 1, month: '2026-12' })

function renderBoard(items: ListingWithProperty[], allowance = team(3)) {
  return render(<MemoryRouter><OffersBoard items={items} allowance={allowance} /></MemoryRouter>)
}

describe('OffersBoard', () => {
  beforeEach(() => mutate.mockReset())

  it('lists the owners asking, with the first one open for an offer', () => {
    renderBoard([entry('a', 0), entry('b', 2, 'alquiler')])
    expect(screen.getAllByTestId('offer-card')).toHaveLength(2)
    expect(screen.getByText('Quiere vender')).toBeTruthy()
    expect(screen.getByText('Pone en alquiler')).toBeTruthy()
    expect(screen.getAllByText('Nadie ofreció todavía').length).toBeGreaterThan(0)
    expect(screen.getAllByText('2 de 3 ofrecieron').length).toBeGreaterThan(0)
    expect(screen.getByTestId('offer-panel')).toBeTruthy()
    expect(screen.getByTestId('offer-line').textContent).toBe('Si te elige, recibes su WhatsApp.')
  })

  it('«Ofrecer ayuda» sends the offer, then says Enviado and keeps the card as waiting', () => {
    renderBoard([entry('a', 0), entry('b', 2)])
    fireEvent.click(screen.getByRole('button', { name: /Ofrecer ayuda/ }))
    expect(mutate).toHaveBeenCalledTimes(1)
    expect(mutate.mock.calls[0]![0]).toMatchObject({ listingId: 'a', realtorId: 'jorge' })
    mutate.mock.calls[0]![1].onSuccess()
    return screen.findByTestId('offer-sent').then(() => {
      expect(screen.getByText('Enviado')).toBeTruthy()
      expect(screen.getByText('Si te elige, recibes su WhatsApp.')).toBeTruthy()
      expect(screen.getByText('Esperando al dueño')).toBeTruthy()
      fireEvent.click(screen.getByRole('button', { name: 'Ver la siguiente' }))
      expect(screen.queryByTestId('offer-sent')).toBeNull()
    })
  })

  it('a team at its limit: the button is off, it says why and offers «¿Necesitas más? Escríbenos»', () => {
    renderBoard([entry('a', 0)], team(5))
    expect(screen.getByRole('button', { name: /Ofrecer ayuda/ }).getAttribute('aria-disabled')).toBe('true')
    expect(screen.getByText('Tu equipo usó las 5 de este mes.')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Escríbenos' }).getAttribute('href')).toContain('wa.me/')
  })

  it('an asesor alone who used his one is told when it comes back, with no «Escríbenos»', () => {
    renderBoard([entry('a', 0)], own(1))
    expect(screen.getByText('Ya usaste tu oportunidad de este mes. Se renueva el 1 de enero.')).toBeTruthy()
    expect(screen.queryByRole('link', { name: 'Escríbenos' })).toBeNull()
  })

  it('an asesor alone: «Es tu oportunidad de diciembre»', () => {
    renderBoard([entry('a', 0)], own(0))
    expect(screen.getByTestId('offer-line').textContent).toBe('Es tu oportunidad de diciembre. Si te elige, recibes su WhatsApp.')
  })

  it('nobody asking: «Aún no hay dueños pidiendo ayuda»', () => {
    renderBoard([], own(0))
    expect(screen.getByText('Aún no hay dueños pidiendo ayuda')).toBeTruthy()
  })

  it('nobody to offer to and the one offer used: «Ya ofreciste ayuda este mes» with the date', () => {
    renderBoard([], own(1))
    expect(screen.getByText('Ya ofreciste ayuda este mes')).toBeTruthy()
    expect(screen.getByText(/Desde el 1 de enero puedes ofrecer ayuda a otro dueño/)).toBeTruthy()
  })

  it('a full listing cannot be offered to', () => {
    const full = entry('a', 3)
    renderBoard([full])
    expect(screen.getByRole('button', { name: /Ofrecer ayuda/ }).getAttribute('aria-disabled')).toBe('true')
  })
})

describe('AllowanceCard', () => {
  it('shows the team counter in the header', () => {
    render(<AllowanceCard allowance={team(3)} />)
    expect(screen.getByText('Sol del Norte · diciembre')).toBeTruthy()
    expect(screen.getByText('3 de hasta 5')).toBeTruthy()
    expect(screen.queryByText('Escríbenos')).toBeNull()
  })
  it('at the limit it offers «Escríbenos»', () => {
    render(<AllowanceCard allowance={team(5)} />)
    expect(screen.getByText('5 de hasta 5')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Escríbenos' })).toBeTruthy()
  })
  it('an asesor alone reads «Tú · diciembre» 0 de 1', () => {
    render(<AllowanceCard allowance={own(0)} />)
    expect(screen.getByText('Tú · diciembre')).toBeTruthy()
    expect(screen.getByText('0 de 1')).toBeTruthy()
  })
})
