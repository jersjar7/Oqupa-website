// ASI-02 — Horario de visitas on the website (boards w-ai-setup3, -pick):
// per day, ranges ("16:00–19:00") chosen with two pickers. Underneath it is
// the app's grid (ASI-01 decisions 1–2): a visit may start on the half hour
// from 8:00 to 20:30 and lasts 30 minutes, so a range runs from 8:00 to 21:00
// at the most; ranges that touch or cross are saved as one; at most 4 a day
// (the server's limit). Hours saved outside that grid are clipped to it.
import type { DayKey, HoursRange, VisitHours } from './visitasService'

export const DAY_KEYS: DayKey[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']
export const DAY_NAMES: Record<DayKey, string> = {
  mon: 'Lunes', tue: 'Martes', wed: 'Miércoles', thu: 'Jueves', fri: 'Viernes', sat: 'Sábado', sun: 'Domingo',
}
export type WeekRanges = Record<DayKey, HoursRange[]>

const STEP = 30
const FIRST = 8 * 60
const LAST_START = 20 * 60 + 30
const LAST_END = LAST_START + STEP
export const MAX_RANGES = 4

const hhmm = (m: number): string => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
const minutes = (s: string): number | null => {
  const m = /^(\d{2}):(\d{2})$/.exec(s)
  return m ? Number(m[1]) * 60 + Number(m[2]) : null
}

/** Start times: 08:00 … 20:30. */
export const FROM_OPTIONS: string[] = Array.from({ length: (LAST_START - FIRST) / STEP + 1 }, (_, i) => hhmm(FIRST + i * STEP))

/** End times after a start, up to 21:00. */
export function toOptions(from: string): string[] {
  const f = minutes(from) ?? FIRST
  const out: string[] = []
  for (let m = f + STEP; m <= LAST_END; m += STEP) out.push(hhmm(m))
  return out
}

/** '9:00', '16:30' — as the board writes them. */
export const hoursLabel = (s: string): string => (s.startsWith('0') ? s.slice(1) : s)
export const rangeLabel = (r: HoursRange): string => `${hoursLabel(r.from)}–${hoursLabel(r.to)}`

export const emptyWeek = (): WeekRanges => ({ mon: [], tue: [], wed: [], thu: [], fri: [], sat: [], sun: [] })

/** The half hours (start minutes) wholly inside the ranges, on the grid. */
function startsOf(ranges: HoursRange[]): Set<number> {
  const out = new Set<number>()
  for (let m = FIRST; m <= LAST_START; m += STEP) {
    for (const r of ranges) {
      const a = minutes(r.from)
      const b = minutes(r.to)
      if (a !== null && b !== null && m >= a && m + STEP <= b) {
        out.add(m)
        break
      }
    }
  }
  return out
}

/** Runs of consecutive half hours as ranges, earliest first. */
function runsOf(starts: Set<number>): HoursRange[] {
  const out: HoursRange[] = []
  let runStart: number | null = null
  let runEnd = 0
  for (let m = FIRST; m <= LAST_START; m += STEP) {
    if (starts.has(m)) {
      runStart ??= m
      runEnd = m + STEP
    } else if (runStart !== null) {
      out.push({ from: hhmm(runStart), to: hhmm(runEnd) })
      runStart = null
    }
  }
  if (runStart !== null) out.push({ from: hhmm(runStart), to: hhmm(runEnd) })
  return out
}

const normal = (ranges: HoursRange[]): HoursRange[] => runsOf(startsOf(ranges))

export function weekFromHours(hours: VisitHours | null): WeekRanges {
  const week = emptyWeek()
  if (!hours) return week
  for (const k of DAY_KEYS) week[k] = normal(hours.weekly[k] ?? [])
  return week
}

/** `weekly` for visitHours.set: every day, Monday first, merged and sorted. */
export function toWeekly(week: WeekRanges): WeekRanges {
  const out = emptyWeek()
  for (const k of DAY_KEYS) out[k] = normal(week[k])
  return out
}

/** A new range for a day ("+ Agregar"), or null when there is no room (or 4 already). */
export function addRangeTo(day: HoursRange[]): HoursRange[] | null {
  if (day.length >= MAX_RANGES) return null
  const taken = startsOf(day)
  const fits = (r: HoursRange) => [...startsOf([r])].every((m) => !taken.has(m))
  for (const r of [{ from: '09:00', to: '13:00' }, { from: '16:00', to: '19:00' }]) {
    if (fits(r)) return [...day, r]
  }
  // An hour after the last range, so the new one does not merge into it.
  const lastEnd = Math.max(FIRST, ...day.map((r) => minutes(r.to) ?? FIRST))
  for (let m = lastEnd + 60; m <= LAST_START; m += STEP) {
    if (!taken.has(m)) return [...day, { from: hhmm(m), to: hhmm(Math.min(m + 60, LAST_END)) }]
  }
  for (let m = FIRST; m <= LAST_START; m += STEP) {
    if (!taken.has(m)) return [...day, { from: hhmm(m), to: hhmm(m + STEP) }]
  }
  return null
}

/** Monday's hours on every weekday; Saturday and Sunday untouched (ASI-01 decision 3). */
export function copyMondayToWeekdays(week: WeekRanges): WeekRanges {
  const mon = week.mon.map((r) => ({ ...r }))
  return { ...week, tue: mon.map((r) => ({ ...r })), wed: mon.map((r) => ({ ...r })), thu: mon.map((r) => ({ ...r })), fri: mon.map((r) => ({ ...r })) }
}

/** The app's words when a day has more separate ranges than the server keeps; null when fine. */
export function tooManyRanges(week: WeekRanges): string | null {
  for (const k of DAY_KEYS) {
    if (normal(week[k]).length > MAX_RANGES) {
      return `El ${DAY_NAMES[k].toLowerCase()} tiene más de 4 tramos. Une algunas horas para guardar.`
    }
  }
  return null
}

/** Would both save the same hours? */
export const sameWeek = (a: WeekRanges, b: WeekRanges): boolean => JSON.stringify(toWeekly(a)) === JSON.stringify(toWeekly(b))
