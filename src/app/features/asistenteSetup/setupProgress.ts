// ASI-11 — where la asistente's set-up stands, computed as the app computes it
// (ASI-05, AsistenteSetupProgress; spec 06 §16.8): the numbered steps after
// the one consent, which of them he has, which are done. Nothing is stored on
// the server; the two skips («No uso Google Calendar», hours «Ahora no») are
// remembered in this browser, per account, as the app remembers them per phone.
import type { AsistenteSettings } from './setupService'

export type SetupStep = 'whatsapp' | 'calendar' | 'hours' | 'prefs' | 'introduce'

/** WA-01's status. `available` false and nothing connected: the step is left out. */
export interface WhatsappLink { available: boolean; connected: boolean; phoneDisplay: string | null }
export const WHATSAPP_UNAVAILABLE: WhatsappLink = { available: false, connected: false, phoneDisplay: null }

export type CalendarLinkState = 'unavailable' | 'not_connected' | 'connected' | 'missing_permission' | 'needs_reconnect'
export interface CalendarLink { state: CalendarLinkState; email: string | null }
export const CALENDAR_UNAVAILABLE: CalendarLink = { state: 'unavailable', email: null }

export interface SetupMemory { calendarSkipped: boolean; hoursSkipped: boolean }
export const NO_MEMORY: SetupMemory = { calendarSkipped: false, hoursSkipped: false }

export interface SetupProgress {
  steps: SetupStep[]
  done: Set<SetupStep>
  completed: boolean
}

export function progressOf(args: {
  settings: Pick<AsistenteSettings, 'setupCompleted' | 'morningReport' | 'followUp'>
  whatsapp: WhatsappLink
  calendar: CalendarLink
  hasHours: boolean
  /** False when the server refuses the agenda (the visits switch off for him): the step is left out. */
  hoursOffered: boolean
  memory: SetupMemory
}): SetupProgress {
  const { settings, whatsapp, calendar, hasHours, hoursOffered, memory } = args
  const steps: SetupStep[] = [
    ...(whatsapp.available || whatsapp.connected ? (['whatsapp'] as const) : []),
    ...(calendar.state !== 'unavailable' ? (['calendar'] as const) : []),
    ...(hoursOffered ? (['hours'] as const) : []),
    'prefs',
    'introduce',
  ]
  const done = new Set<SetupStep>()
  if (whatsapp.connected) done.add('whatsapp')
  if (calendar.state === 'connected' || memory.calendarSkipped) done.add('calendar')
  if (hasHours || memory.hoursSkipped) done.add('hours')
  // Her three answers are saved together; two of them read null until chosen.
  if (settings.morningReport !== null && settings.followUp !== null) done.add('prefs')
  if (settings.setupCompleted) done.add('introduce')
  const kept = settings.setupCompleted ? new Set(steps) : new Set(steps.filter((s) => done.has(s)))
  return { steps, done: kept, completed: settings.setupCompleted }
}

/** Where SEGUIR returns: the first step not done; null when all are. */
export const nextStep = (p: SetupProgress): SetupStep | null => p.steps.find((s) => !p.done.has(s)) ?? null

/** 1-based, as «Paso 3 de 5» reads. */
export const numberOf = (p: SetupProgress, step: SetupStep): number => p.steps.indexOf(step) + 1

// --- The two skips, in this browser ------------------------------------------------

const key = (uid: string) => `oqupa.asistenteSetup.${uid}`

export function readMemory(uid: string): SetupMemory {
  try {
    const raw = window.localStorage.getItem(key(uid))
    const o = raw ? (JSON.parse(raw) as Partial<SetupMemory>) : null
    return { calendarSkipped: o?.calendarSkipped === true, hoursSkipped: o?.hoursSkipped === true }
  } catch {
    return NO_MEMORY
  }
}

export function writeMemory(uid: string, m: SetupMemory): void {
  try {
    window.localStorage.setItem(key(uid), JSON.stringify(m))
  } catch {
    // Private window or storage off: the skip lasts this visit only.
  }
}
