import type { RatingInvite } from '../ratingsLib'

/** An open visit invite for the asesor «lu» (the visit was Wednesday 9 December, Lima). */
export const invite = (over: Partial<RatingInvite & { lateCancel: boolean }>): RatingInvite => {
  const base = { kind: 'visit' as const, at: new Date('2026-12-09T20:00:00Z'), lateCancel: false, usedAt: null, expiresAt: new Date('2099-01-01T00:00:00Z') }
  const m = { ...base, ...over }
  return { ...m, asksAttendance: m.kind === 'visit' && !m.lateCancel }
}
