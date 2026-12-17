/**
 * PUB-32 — «WhatsApp de asesores · salud» talks to the server through one
 * callable, listWhatsappHealth (TEAM-08, oqupa/functions lib/ops-wa.js;
 * platform spec 17 §13). The WhatsApp area only: the server checks its own
 * copy of the area list and logs the opening before it answers. A row holds
 * the asesor's uid, his account name and numbers — never his phone number,
 * the business name or any message.
 */
import { callOps } from '../opsApi'

export interface HealthRow {
  uid: string
  name: string | null
  connected: boolean
  /** Days since WhatsApp Business was last known in use (his own message, or the day it was linked). */
  daysSinceUse: number | null
  /** Days since he last wrote from it himself; null if he has not since linking. */
  daysSinceOwnMessage: number | null
  /** 10 or more quiet days: Meta unlinks a number after about 14. */
  atRisk: boolean
  disconnected: { by: 'asesor' | 'meta'; inactivity: boolean; daysAgo: number | null } | null
  messagesThisMonth: number | null
  cap: number
  paused: boolean
}

export interface HealthSummary {
  connected: number
  total: number
  atRisk: number
  nearCap: number
  paused: number
  /** Numbers linked in the last 7 days, of Meta's weekly limit (PUB-32; absent on an older server). */
  newThisWeek?: number
  newLimit?: number
}

export interface HealthList {
  status: 'ok'
  truncated: boolean
  /** The Lima month counted, `YYYY-MM`. */
  month: string
  summary: HealthSummary
  rows: HealthRow[]
}

export const healthApi = {
  list: () => callOps<HealthList>('listWhatsappHealth', {}),
}
