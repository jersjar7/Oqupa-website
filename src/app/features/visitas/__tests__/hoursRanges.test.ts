// ASI-02 — the website's Horario de visitas edits ranges ("16:00–19:00",
// board w-ai-setup3) where the app taps 30-minute chips; both save the same
// thing (ASI-01 decisions 1–2): 30-minute visits back to back, start times
// from 8:00 to 20:30, so a range ends at 21:00 at the latest, at most 4
// ranges a day, and anything saved outside that grid is replaced on GUARDAR.
import { describe, it, expect } from 'vitest'
import {
  DAY_KEYS, FROM_OPTIONS, addRangeTo, copyMondayToWeekdays, emptyWeek, hoursLabel, rangeLabel,
  sameWeek, toOptions, toWeekly, tooManyRanges, weekFromHours,
} from '../hoursRanges'

describe('the picker’s times', () => {
  it('starts from 8:00 to 20:30, ends after the start up to 21:00, on the half hour', () => {
    expect(FROM_OPTIONS[0]).toBe('08:00')
    expect(FROM_OPTIONS[FROM_OPTIONS.length - 1]).toBe('20:30')
    expect(FROM_OPTIONS).toHaveLength(26)
    expect(toOptions('20:00')).toEqual(['20:30', '21:00'])
    expect(toOptions('08:00')[0]).toBe('08:30')
  })
  it('as the board writes them', () => {
    expect(hoursLabel('09:00')).toBe('9:00')
    expect(hoursLabel('16:30')).toBe('16:30')
    expect(rangeLabel({ from: '16:00', to: '19:00' })).toBe('16:00–19:00')
  })
})

describe('from the server, and back', () => {
  it('reads the saved hours onto the grid (every day, [] when closed)', () => {
    const week = weekFromHours({
      weekly: { mon: [{ from: '16:00', to: '19:00' }], tue: [], wed: [], thu: [], fri: [], sat: [{ from: '09:00', to: '13:00' }], sun: [] },
      slotMinutes: 30, bufferMinutes: 0, version: 3,
    })
    expect(week.mon).toEqual([{ from: '16:00', to: '19:00' }])
    expect(week.sat).toEqual([{ from: '09:00', to: '13:00' }])
    expect(week.sun).toEqual([])
    expect(weekFromHours(null)).toEqual(emptyWeek())
  })
  it('hours outside the grid are clipped to it (decision 2), off-grid edges drop the partial half hour', () => {
    const week = weekFromHours({
      weekly: { mon: [{ from: '07:00', to: '22:00' }], tue: [{ from: '09:15', to: '10:45' }], wed: [], thu: [], fri: [], sat: [], sun: [] },
      slotMinutes: 60, bufferMinutes: 0, version: 1,
    })
    expect(week.mon).toEqual([{ from: '08:00', to: '21:00' }])
    expect(week.tue).toEqual([{ from: '09:30', to: '10:30' }])
  })
  it('saves every day, Monday first; touching or crossing ranges become one', () => {
    const week = { ...emptyWeek(), mon: [{ from: '16:00', to: '19:00' }, { from: '09:00', to: '12:00' }, { from: '11:00', to: '13:00' }], fri: [{ from: '09:00', to: '10:00' }, { from: '10:00', to: '11:00' }] }
    const weekly = toWeekly(week)
    expect(Object.keys(weekly)).toEqual(DAY_KEYS)
    expect(weekly.mon).toEqual([{ from: '09:00', to: '13:00' }, { from: '16:00', to: '19:00' }])
    expect(weekly.fri).toEqual([{ from: '09:00', to: '11:00' }])
    expect(weekly.sun).toEqual([])
  })
})

describe('editing', () => {
  it('Agregar: 9:00–13:00 first, then 16:00–19:00, then the next free hour; none when the day is full', () => {
    let day = addRangeTo([])!
    expect(day).toEqual([{ from: '09:00', to: '13:00' }])
    day = addRangeTo(day)!
    expect(day[1]).toEqual({ from: '16:00', to: '19:00' })
    day = addRangeTo(day)!
    expect(day[2]).toEqual({ from: '20:00', to: '21:00' })
    expect(addRangeTo([{ from: '08:00', to: '21:00' }])).toBeNull()
    expect(addRangeTo([{ from: '08:00', to: '09:00' }, { from: '10:00', to: '11:00' }, { from: '12:00', to: '13:00' }, { from: '14:00', to: '15:00' }])).toBeNull()
  })
  it('Copiar de lunes a viernes puts Monday on every weekday, never the weekend', () => {
    const week = { ...emptyWeek(), mon: [{ from: '16:00', to: '19:00' }], sat: [{ from: '09:00', to: '13:00' }], wed: [{ from: '08:00', to: '09:00' }] }
    const copied = copyMondayToWeekdays(week)
    for (const k of ['mon', 'tue', 'wed', 'thu', 'fri'] as const) expect(copied[k]).toEqual([{ from: '16:00', to: '19:00' }])
    expect(copied.sat).toEqual([{ from: '09:00', to: '13:00' }])
  })
  it('more than 4 separate ranges in one day is caught before sending', () => {
    const five = [['08:00', '08:30'], ['09:00', '09:30'], ['10:00', '10:30'], ['11:00', '11:30'], ['12:00', '12:30']].map(([from, to]) => ({ from: from!, to: to! }))
    expect(tooManyRanges({ ...emptyWeek(), wed: five })).toBe('El miércoles tiene más de 4 tramos. Une algunas horas para guardar.')
    expect(tooManyRanges({ ...emptyWeek(), wed: five.slice(0, 4) })).toBeNull()
  })
  it('a change that saves the same hours is no change', () => {
    const a = { ...emptyWeek(), mon: [{ from: '09:00', to: '10:00' }, { from: '10:00', to: '11:00' }] }
    const b = { ...emptyWeek(), mon: [{ from: '09:00', to: '11:00' }] }
    expect(sameWeek(a, b)).toBe(true)
    expect(sameWeek(a, emptyWeek())).toBe(false)
  })
})
