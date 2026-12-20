import { describe, it, expect } from 'vitest'
import {
  NEW_LANDING_SWITCH, showNewLanding, landingKind, teamMonthlyUsd, clampSeats, brandSlug, nextChatStep, CHAT_SCRIPT,
  activeSceneFor, chipScrollTarget, storyPosition,
} from '../landingLogic'
import { approxSoles, formatUsd } from '@/app/components/ui/PaymentReview'

describe('the newLanding switch', () => {
  it('is named newLanding', () => expect(NEW_LANDING_SWITCH).toBe('newLanding'))
  it('shows, on a computer or a phone, only with the switch on and read', () => {
    expect(showNewLanding(true, true)).toBe(true)
    expect(showNewLanding(true, false)).toBe(true) // LAND-M: the phone has its own landing
    expect(showNewLanding(false, true)).toBe(false)
    expect(showNewLanding(false, false)).toBe(false)
    expect(showNewLanding('loading', true)).toBe(false)
  })
  it('picks the computer landing from 768 px up and the phone landing below', () => {
    expect(landingKind(true, true)).toBe('computer')
    expect(landingKind(true, false)).toBe('phone')
    expect(landingKind(false, false)).toBeNull()
    expect(landingKind('loading', false)).toBeNull()
  })
})

describe('the team calculator', () => {
  it('one asesor is the Negocio price', () => expect(teamMonthlyUsd(1, 0)).toBeCloseTo(9.99, 2))
  it('adds 2.99 per extra asesor and 5.99 per Asistente IA', () => {
    expect(teamMonthlyUsd(5, 0)).toBeCloseTo(9.99 + 4 * 2.99, 2)
    expect(teamMonthlyUsd(5, 5)).toBeCloseTo(51.9, 2)
  })
  it('keeps seats in 1..99 and Asistentes within the seats', () => {
    expect(clampSeats(0, 0)).toEqual({ seats: 1, ai: 0 })
    expect(clampSeats(120, 0)).toEqual({ seats: 99, ai: 0 })
    expect(clampSeats(2, 5)).toEqual({ seats: 2, ai: 2 })
    expect(clampSeats(3, -1)).toEqual({ seats: 3, ai: 0 })
  })
  it('its soles line is the drawn one', () => {
    expect(formatUsd(teamMonthlyUsd(5, 5))).toBe('US$ 51.90')
    expect(approxSoles(teamMonthlyUsd(5, 5))).toBe('aprox. S/. 194.60')
  })
})

describe('soles under the dollar prices', () => {
  it('matches the drawn lines', () => {
    expect(approxSoles(9.99)).toBe('aprox. S/. 37.50')
    expect(approxSoles(2.99)).toBe('aprox. S/. 11.20')
    expect(approxSoles(5.99)).toBe('aprox. S/. 22.50')
    expect(approxSoles(4.99)).toBe('aprox. S/. 18.70')
  })
})

describe('Tu marca preview', () => {
  it('makes a slug without accents', () => {
    expect(brandSlug('  Inmobiliaria Tallán Norte! ')).toBe('inmobiliaria-tallan-norte')
    expect(brandSlug('')).toBe('tu-marca')
    expect(brandSlug('***')).toBe('tu-marca')
    expect(brandSlug('a'.repeat(80)).length).toBe(48)
  })
})

describe('the assistant chat simulation', () => {
  it('plays three replies, then ends on the booked visit', () => {
    expect(CHAT_SCRIPT).toHaveLength(3)
    let i = 0
    const labels: string[] = []
    for (;;) {
      const s = nextChatStep(i)
      labels.push(s.button)
      if (s.done) break
      i = s.index
    }
    expect(labels).toEqual(['Elegir un horario →', 'Confirmar visita →', '✓ Visita agendada'])
  })
  it('does not go past the end', () => expect(nextChatStep(3).index).toBe(3))
})

describe('the lateral story: chips and slides stay in step', () => {
  it('rounds the scroll position to a slide', () => {
    expect(activeSceneFor(0.2, -1, 5)).toBe(0)
    expect(activeSceneFor(2.4, -1, 5)).toBe(2)
  })
  it('holds the current slide until the position is well past the middle (hysteresis)', () => {
    expect(activeSceneFor(1.5, 1, 5)).toBe(1)
    expect(activeSceneFor(1.7, 1, 5)).toBe(2)
    expect(activeSceneFor(0.4, 1, 5)).toBe(0)
  })
  it('never leaves 0..count-1', () => {
    expect(activeSceneFor(9, 4, 5)).toBe(4)
    expect(activeSceneFor(-3, 0, 5)).toBe(0)
  })
  it('a chip scrolls to just inside its own slide, and that scroll lands on the same slide', () => {
    const step = 400
    for (let i = 0; i < 5; i++) {
      const y = chipScrollTarget({ rootTop: 1000, scrollY: 0, pinTop: 60, step }, i)
      const pos = storyPosition({ rootTop: 1000 - y, pinTop: 60, step }, 5)
      expect(activeSceneFor(pos, -1, 5)).toBe(i)
    }
  })
})
