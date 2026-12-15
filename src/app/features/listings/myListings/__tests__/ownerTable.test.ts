// PUB-14 — the table's pure rules: the chip's word, what it offers, the
// gateway commands one change takes, and the boost line (an end date, never
// days counting down).
import { describe, it, expect } from 'vitest'
import { asksFirst, boostUntilLine, chipStatusOf, genderOf, statusOptions, stepsFor } from '../ownerTable'
import { statusLabel } from '@/app/components/ui/StatusChip'

describe('chipStatusOf', () => {
  it('active reads Disponible, never Activo', () => {
    const s = chipStatusOf({ status: 'active' })
    expect(s).toBe('available')
    expect(statusLabel(s!, 'f')).toBe('Disponible')
    expect(statusLabel(s!, 'f')).not.toMatch(/activ/i)
  })
  it('active + availability reserved reads Reservada; a stale reservation on a closed listing does not', () => {
    expect(chipStatusOf({ status: 'active', availability: 'reserved' })).toBe('reserved')
    expect(chipStatusOf({ status: 'sold', availability: 'reserved' })).toBe('sold')
  })
  it('deactivated and an old expired read Pausada; drafts have no chip', () => {
    expect(chipStatusOf({ status: 'deactivated' })).toBe('paused')
    expect(chipStatusOf({ status: 'expired' })).toBe('paused')
    expect(chipStatusOf({ status: 'rented' })).toBe('rented')
    expect(chipStatusOf({ status: 'draft' })).toBeNull()
  })
})

describe('genderOf', () => {
  it('la casa, el departamento', () => {
    expect(genderOf('casa')).toBe('f')
    expect(genderOf('departamento')).toBe('m')
    expect(genderOf(undefined)).toBe('f')
  })
})

describe('statusOptions', () => {
  it('a sale closes as Vendida, a rental as Alquilada', () => {
    expect(statusOptions('available', false, true)).toEqual(['available', 'reserved', 'paused', 'sold'])
    expect(statusOptions('available', true, true)).toEqual(['available', 'reserved', 'paused', 'rented'])
  })
  it('Reservada only while its switch is on (kept on screen when already reserved)', () => {
    expect(statusOptions('available', false, false)).toEqual(['available', 'paused', 'sold'])
    expect(statusOptions('reserved', false, false)).toEqual(['available', 'reserved', 'paused', 'sold'])
  })
  it('never offers what the server refuses: paused → sold, closed → paused', () => {
    expect(statusOptions('paused', false, true)).toEqual(['available', 'reserved', 'paused'])
    expect(statusOptions('sold', false, true)).toEqual(['available', 'reserved', 'sold'])
  })
})

describe('stepsFor', () => {
  it('Disponible ↔ Reservada is one setAvailability with what she saw', () => {
    expect(stepsFor({ status: 'active' }, 'reserved')).toEqual([
      { command: 'listing.setAvailability', availability: 'reserved', expectedAvailability: 'available' },
    ])
    expect(stepsFor({ status: 'active', availability: 'reserved' }, 'available')).toEqual([
      { command: 'listing.setAvailability', availability: 'available', expectedAvailability: 'reserved' },
    ])
  })
  it('closing or pausing an active listing is one setStatus', () => {
    expect(stepsFor({ status: 'active' }, 'sold')).toEqual([{ command: 'listing.setStatus', status: 'sold', expectedStatus: 'active' }])
    expect(stepsFor({ status: 'active', availability: 'reserved' }, 'paused')).toEqual([{ command: 'listing.setStatus', status: 'deactivated', expectedStatus: 'active' }])
  })
  it('a paused listing made Reservada: back to active, then reserved', () => {
    expect(stepsFor({ status: 'deactivated' }, 'reserved')).toEqual([
      { command: 'listing.setStatus', status: 'active', expectedStatus: 'deactivated' },
      { command: 'listing.setAvailability', availability: 'reserved', expectedAvailability: 'available' },
    ])
    expect(stepsFor({ status: 'rented' }, 'available')).toEqual([{ command: 'listing.setStatus', status: 'active', expectedStatus: 'rented' }])
  })
  it('nothing for the same status or a move the server refuses', () => {
    expect(stepsFor({ status: 'active' }, 'available')).toEqual([])
    expect(stepsFor({ status: 'sold' }, 'paused')).toEqual([])
  })
})

describe('asksFirst', () => {
  it('closing asks; pausing asks only with a live boost; the rest act at once', () => {
    expect(asksFirst('sold', false)).toBe('close')
    expect(asksFirst('rented', false)).toBe('close')
    expect(asksFirst('paused', true)).toBe('pauseBoost')
    expect(asksFirst('paused', false)).toBeNull()
    expect(asksFirst('reserved', true)).toBeNull()
  })
})

describe('boostUntilLine', () => {
  it('the end date in Lima, never a day count', () => {
    // 2027-01-08 03:00 UTC is still 7 January in Lima (UTC−5).
    const line = boostUntilLine(new Date('2027-01-08T03:00:00Z'), new Date('2026-12-14T15:00:00Z'))
    expect(line).toBe('Destacado · hasta el 7 ene 2027')
    expect(boostUntilLine(new Date('2026-12-30T17:00:00Z'), new Date('2026-12-14T15:00:00Z'))).toBe('Destacado · hasta el 30 dic')
    expect(line).not.toMatch(/días|restante/)
  })
  it('September is «set», as in Peru', () => {
    expect(boostUntilLine(new Date('2026-09-10T17:00:00Z'), new Date('2026-09-01T15:00:00Z'))).toBe('Destacado · hasta el 10 set')
  })
})
