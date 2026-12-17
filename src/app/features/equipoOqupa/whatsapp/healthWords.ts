/**
 * PUB-32 — the words of «WhatsApp de asesores · salud» (concept M17). Pure:
 * every number comes from the server (TEAM-08, spec 17 §13); this only says it.
 */
import type { HealthRow } from './healthApi'

export const CAP = 950
/** The bar turns amber from 900 (the second warning) and red at the cap, when la Asistente pauses. */
export const NEAR_CAP = 900

export type ConnTone = 'off' | 'risk' | 'ok'

/** ¿Conectado?: «No» red, «Sí · por desconectarse» yellow, «Sí» green. */
export function connectionWord(row: Pick<HealthRow, 'connected' | 'atRisk'>): { tone: ConnTone; text: string } {
  if (!row.connected) return { tone: 'off', text: 'No' }
  if (row.atRisk) return { tone: 'risk', text: 'Sí · por desconectarse' }
  return { tone: 'ok', text: 'Sí' }
}

const ago = (days: number | null | undefined): string => {
  if (typeof days !== 'number' || !Number.isFinite(days)) return ''
  if (days <= 0) return 'hoy'
  if (days === 1) return 'ayer'
  return `hace ${days} días`
}

/**
 * His own last reply: «Hoy», «Ayer», «Hace 11 días»; «Aún no escribe» when he
 * has not written since linking (the quiet days still count from the link).
 * Disconnected, who let go and when.
 */
export function lastReplyWord(row: Pick<HealthRow, 'connected' | 'daysSinceOwnMessage' | 'daysSinceUse' | 'disconnected'>): string {
  if (!row.connected) {
    const d = row.disconnected
    const when = ago(d?.daysAgo)
    const who = d?.by === 'asesor'
      ? 'Se desconectó él'
      : d?.inactivity ? 'Meta lo desconectó por falta de uso' : 'Meta lo desconectó'
    return when ? `${who} ${when}` : who
  }
  const own = row.daysSinceOwnMessage
  if (typeof own === 'number') {
    if (own <= 0) return 'Hoy'
    if (own === 1) return 'Ayer'
    return `Hace ${own} días`
  }
  return typeof row.daysSinceUse === 'number' && row.daysSinceUse > 0
    ? `Aún no escribe · conectado ${ago(row.daysSinceUse)}`
    : 'Aún no escribe'
}

export type UsageTone = 'ok' | 'near' | 'full'

/** «640 de 950», the bar's fill (0–1) and its colour. */
export function usageOf(row: Pick<HealthRow, 'messagesThisMonth' | 'cap' | 'paused'>): { text: string; fill: number; tone: UsageTone } | null {
  const n = row.messagesThisMonth
  if (typeof n !== 'number' || !Number.isFinite(n)) return null
  const cap = typeof row.cap === 'number' && row.cap > 0 ? row.cap : CAP
  const tone: UsageTone = row.paused || n >= cap ? 'full' : n >= NEAR_CAP ? 'near' : 'ok'
  return { text: `${n} de ${cap}`, fill: Math.max(0, Math.min(1, n / cap)), tone }
}

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']

/** «En pausa hasta el 1 de enero», from the server's month (`2026-12`). */
export function pausedUntil(month: string | null | undefined): string {
  const m = /^\d{4}-(\d{2})$/.exec(month ?? '')
  const i = m ? Number(m[1]) : NaN
  return i >= 1 && i <= 12 ? `En pausa hasta el 1 de ${MONTHS[i % 12]}` : 'En pausa hasta el día 1'
}

/** «Altas esta semana: 4 de 10», or null when the server does not send it. */
export function altasWord(summary: { newThisWeek?: number; newLimit?: number } | null | undefined): { text: string; full: boolean } | null {
  const n = summary?.newThisWeek
  const max = summary?.newLimit
  if (typeof n !== 'number' || typeof max !== 'number') return null
  return { text: `Altas esta semana: ${n} de ${max}`, full: n >= max }
}
