// LST-12 (ADR-071, platform spec 02 §3.3): the one place the website turns a
// listing's stored status + availability into the word people see.
import { describe, expect, it } from 'vitest'
import { isReserved, listingStatusWord, listingStatusTone, reservedLine } from '../listingStatusWord'

const l = (status: string, availability?: string) => ({ status, availability }) as never

describe('listingStatusWord', () => {
  it('an active listing reads "Disponible", never "Activo"', () => {
    expect(listingStatusWord(l('active'), 'casa')).toBe('Disponible')
    expect(listingStatusWord(l('active', 'available'), 'departamento')).toBe('Disponible')
  })
  it('a Reservada agrees with the property type', () => {
    expect(listingStatusWord(l('active', 'reserved'), 'casa')).toBe('Reservada')
    expect(listingStatusWord(l('active', 'reserved'), 'oficina')).toBe('Reservada')
    expect(listingStatusWord(l('active', 'reserved'), 'departamento')).toBe('Reservado')
    expect(listingStatusWord(l('active', 'reserved'), 'terreno')).toBe('Reservado')
    expect(listingStatusWord(l('active', 'reserved'), undefined)).toBe('Reservada')
  })
  it('a stale availability on a closed listing never shows: the status wins', () => {
    expect(listingStatusWord(l('sold', 'reserved'), 'casa')).toBe('Vendido')
    expect(isReserved(l('deactivated', 'reserved'))).toBe(false)
  })
  it('the other statuses read as before', () => {
    expect(listingStatusWord(l('deactivated'), 'casa')).toBe('Desactivado')
    expect(listingStatusWord(l('rented'), 'casa')).toBe('Alquilado')
  })
  it('no status ever reads "Activo"', () => {
    for (const s of ['draft', 'paymentPending', 'active', 'expired', 'deactivated', 'sold', 'rented']) {
      for (const a of [undefined, 'available', 'reserved']) {
        expect(listingStatusWord(l(s, a), 'casa')).not.toMatch(/^activ/i)
      }
    }
  })
  it('tone: green Disponible, yellow Reservada', () => {
    expect(listingStatusTone(l('active'))).toBe('success')
    expect(listingStatusTone(l('active', 'reserved'))).toBe('warning')
    expect(listingStatusTone(l('sold', 'reserved'))).toBe('neutral')
  })
  it('the buyer line says no new contacts, in agreement', () => {
    expect(reservedLine('casa')).toBe('Está reservada: por ahora no recibe contactos nuevos.')
    expect(reservedLine('departamento')).toBe('Está reservado: por ahora no recibe contactos nuevos.')
  })
})

// ALN-05 (w-listing-reserved): the card in «Lo ofrece» — two lines, in agreement.
describe('reservedCard', () => {
  it('says what Reservada means, agreeing with the type', async () => {
    const { reservedCard } = await import('../listingStatusWord')
    expect(reservedCard('casa')).toEqual({ title: 'Está reservada', line: 'Por ahora no recibe contactos nuevos.' })
    expect(reservedCard('departamento')).toEqual({ title: 'Está reservado', line: 'Por ahora no recibe contactos nuevos.' })
    expect(reservedCard(undefined).title).toBe('Está reservada')
  })
})
