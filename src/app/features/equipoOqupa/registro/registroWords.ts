/**
 * PUB-32 — the Registro's words (concept M19): each coded entry the server
 * wrote (spec 17 §12) said in Spanish. Pure. The codes are the server's
 * lists (oqupa/functions lib/ops-log.js KINDS); a code this file does not
 * know is said generically, never shown raw.
 */
import { kindLabel, subjectLine } from '../opsWords'
import type { RegistroEntry } from './registroApi'

const RUC_REASON: Record<string, string> = {
  not_representative: 'no figura como representante legal',
  ruc_not_active: 'el RUC no está activo y habido',
  other: 'otro motivo',
}

function money(amount: unknown, currency: unknown): string {
  if (typeof amount !== 'number' || !Number.isFinite(amount)) return ''
  const v = (amount / 100).toFixed(2)
  const c = typeof currency === 'string' ? currency.toUpperCase() : ''
  if (c === 'USD') return `US$ ${v}`
  if (c === 'PEN') return `S/ ${v}`
  return /^[A-Z]{3}$/.test(c) ? `${v} ${c}` : v
}

/** What was decided: «Aprobó el RUC», «Pidió un documento: vigencia de poder», «Reembolsó US$ 4.99». */
export function decisionWord(e: Pick<RegistroEntry, 'kind' | 'decision' | 'details'>): string {
  const d = e.details ?? {}
  const shared: Record<string, string> = { reopened: 'Reabrió el caso', void: 'Anuló el caso' }
  if (e.kind === 'ruc.check') {
    switch (e.decision) {
      case 'approved': return d.basis === 'document' ? 'Aprobó el RUC con un documento' : 'Aprobó el RUC'
      case 'asked': return d.doc === 'vigencia_poder' ? 'Pidió un documento: vigencia de poder' : 'Pidió un documento'
      case 'rejected': {
        const why = typeof d.reason === 'string' ? RUC_REASON[d.reason] : undefined
        return why ? `Rechazó: ${why}` : 'Rechazó'
      }
    }
  }
  if (e.kind === 'mvcs.check') {
    switch (e.decision) {
      case 'confirmado': return 'Confirmó el registro MVCS'
      case 'no_figura': return 'No figura en el registro MVCS'
      case 'no_vigente': return 'Figura, pero no vigente'
    }
  }
  if (e.kind === 'libro.hoja') {
    switch (e.decision) {
      case 'answered': {
        const as = d.handledAs === 'queja' ? 'Respondió la queja' : 'Envió la respuesta'
        return d.onTime === false ? `${as} · fuera de plazo` : as
      }
      case 'refundRequested': {
        const m = money(d.amount, d.currency)
        return m ? `Pidió el reembolso de ${m}` : 'Pidió el reembolso'
      }
      case 'refunded': {
        const m = money(d.amount, d.currency)
        return m ? `Reembolsó ${m}` : 'Reembolsó'
      }
    }
  }
  if (e.decision && Object.prototype.hasOwnProperty.call(shared, e.decision)) return shared[e.decision] ?? 'Tomó una decisión'
  return 'Tomó una decisión'
}

/** What it was about: «Verificar RUC · Inmobiliaria 7xKq», «Libro de Reclamaciones · Hoja 000000004-2026». */
export function aboutWord(e: Pick<RegistroEntry, 'kind' | 'subject'>): string {
  const k = e.kind ? kindLabel(e.kind) : 'Caso'
  const s = subjectLine(e.subject)
  return s ? `${k} · ${s}` : k
}

const LIMA_MS = 5 * 3600_000
const DAY_MS = 24 * 3600_000
const MON = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'set', 'oct', 'nov', 'dic']

/** «18 dic, 11:20» (Lima). */
export function whenWord(ms: number | null | undefined): string {
  if (typeof ms !== 'number' || !Number.isFinite(ms)) return '—'
  const d = new Date(ms - LIMA_MS)
  return `${d.getUTCDate()} ${MON[d.getUTCMonth()]}, ${d.getUTCHours()}:${String(d.getUTCMinutes()).padStart(2, '0')}`
}

/** «viernes 18 dic., 11:30» for the subtitle. */
export function nowWord(ms: number): string {
  const DOW = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
  const d = new Date(ms - LIMA_MS)
  return `${DOW[d.getUTCDay()]} ${d.getUTCDate()} ${MON[d.getUTCMonth()]}, ${d.getUTCHours()}:${String(d.getUTCMinutes()).padStart(2, '0')}`
}

/** The Lima day `YYYY-MM-DD` of an instant. */
export const limaDay = (ms: number): string => new Date(ms - LIMA_MS).toISOString().slice(0, 10)

/** The periods the screen offers (the server takes at most a year). */
export const PERIODS = [
  { days: 7, label: 'Últimos 7 días' },
  { days: 14, label: 'Últimos 14 días' },
  { days: 30, label: 'Últimos 30 días' },
  { days: 90, label: 'Últimos 90 días' },
  { days: 365, label: 'Último año' },
] as const
export type PeriodDays = (typeof PERIODS)[number]['days']

/** The last `days` Lima days, today included: `{from, to}` as the server takes them. */
export function periodOf(days: number, nowMs: number): { from: string; to: string } {
  return { from: limaDay(nowMs - (days - 1) * DAY_MS), to: limaDay(nowMs) }
}
