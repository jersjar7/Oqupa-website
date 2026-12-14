
/**
 * La asistente's daily report (AS-10, platform spec 06 §17), one document per
 * Lima day at asistenteMonitor/{day}. Written nightly (04:30 Lima) by the
 * asistenteMonitorDaily Cloud Function; readable only by the metrics list
 * (firestore.rules, isMetricsViewer). Counts, check codes and the asesor's
 * first name and initial — never a buyer or a message.
 */
export interface AsistenteTotals {
  turns: number
  modelTurns: number
  blocked: number
  fallbacks: number
  refusals: number
  handoffs: number
  ceiling: number
  errors: number
  costMicros: number
}

export interface AsistenteAsesorRow extends Omit<AsistenteTotals, 'costMicros'> {
  uid: string
  name: string
  /** true: only simulator chats; false: a real chat; null: cost but no chat that day. */
  simulated: boolean | null
  costMicros: number
  calls: number
  voiceNotes: number
}

export interface AsistenteAlert {
  code: 'cost_high' | 'refusals' | 'fallbacks' | 'blocks' | 'model_retirement' | string
  value: number
  uid?: string
}

export interface AsistenteReport {
  day: string
  totals: AsistenteTotals
  checks: Record<string, number>
  asesores: AsistenteAsesorRow[]
  memory: { checked: number; unchecked: number; repaired: number; drift: Record<string, number> } | null
  model: { name: string; promptVersion: string; retiresNotBefore: string; daysLeft: number }
  alerts: AsistenteAlert[]
  truncated: boolean
}

/** The newest reports, newest first. */
export async function listAsistenteReports(days = 14): Promise<AsistenteReport[]> {
  // Loaded on demand: opening Números (and its tests) never starts Firebase for this tab.
  const [{ collection, getDocs, limit, orderBy, query }, { db }] = await Promise.all([
    import('firebase/firestore'),
    import('@/lib/firebase'),
  ])
  const snap = await getDocs(query(collection(db, 'asistenteMonitor'), orderBy('day', 'desc'), limit(days)))
  return snap.docs.map((d) => normalizeReport(d.data()))
}

const TOTAL_KEYS: Array<keyof AsistenteTotals> = ['turns', 'modelTurns', 'blocked', 'fallbacks', 'refusals', 'handoffs', 'ceiling', 'errors', 'costMicros']
const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0)

/** Missing or odd fields become 0 / empty, so an older or partial report never shows "NaN". */
export function normalizeReport(raw: Record<string, unknown>): AsistenteReport {
  const r = raw as Partial<AsistenteReport>
  const totalsRaw = (r.totals ?? {}) as Partial<AsistenteTotals>
  const totals = Object.fromEntries(TOTAL_KEYS.map((k) => [k, n(totalsRaw[k])])) as unknown as AsistenteTotals
  const model = (r.model ?? {}) as Partial<AsistenteReport['model']>
  return {
    day: typeof r.day === 'string' ? r.day : '',
    totals,
    checks: r.checks && typeof r.checks === 'object' ? r.checks : {},
    asesores: (Array.isArray(r.asesores) ? r.asesores : []).map((a) => ({
      ...a,
      name: typeof a?.name === 'string' ? a.name : 'Sin nombre',
      ...Object.fromEntries(TOTAL_KEYS.map((k) => [k, n((a as unknown as Record<string, unknown>)?.[k])])),
      calls: n(a?.calls),
      voiceNotes: n(a?.voiceNotes),
    })) as AsistenteAsesorRow[],
    memory: r.memory && typeof r.memory === 'object'
      ? { checked: n(r.memory.checked), unchecked: n(r.memory.unchecked), repaired: n(r.memory.repaired), drift: r.memory.drift ?? {} }
      : null,
    model: {
      name: typeof model.name === 'string' ? model.name : '',
      promptVersion: typeof model.promptVersion === 'string' ? model.promptVersion : '',
      retiresNotBefore: typeof model.retiresNotBefore === 'string' ? model.retiresNotBefore : '',
      daysLeft: n(model.daysLeft),
    },
    alerts: Array.isArray(r.alerts) ? r.alerts : [],
    truncated: r.truncated === true,
  }
}
