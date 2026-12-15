import { useCallback, useEffect, useRef, useState } from 'react'
import { isDenied, OpsError, opsApi, type OpsRow } from './opsApi'
import type { QueueArea } from './opsWords'

export type AreaState =
  | { status: 'loading' }
  | { status: 'ok'; rows: OpsRow[]; truncated: boolean }
  | { status: 'denied' }
  | { status: 'off' }
  | { status: 'error' }
  | { status: 'signin' }

export type QueueRow = OpsRow & { area: QueueArea }

/** How a failed call reads on screen. */
export function stateOfError(err: unknown): AreaState {
  const code = err instanceof OpsError ? err.code : 'internal'
  if (isDenied(code)) return { status: 'denied' }
  if (code === 'failed-precondition') return { status: 'off' }
  if (code === 'unauthenticated') return { status: 'signin' }
  return { status: 'error' }
}

/**
 * The open cases of each given area, one listOpsQueue call per area. Only the
 * areas passed in are asked for — Hoy passes the person's own — and the
 * server checks each one again and logs the opening.
 */
export function useOpsQueues(areas: readonly QueueArea[]) {
  const key = areas.join(',')
  const [states, setStates] = useState<Record<string, AreaState>>(() =>
    Object.fromEntries(areas.map((a) => [a, { status: 'loading' } as AreaState])))
  // One sequence per area: only the newest answer for an area is kept, so a
  // reload after TOMAR never cancels another area's first load, and two
  // reloads of one area cannot land out of order.
  const seq = useRef<Record<string, number>>({})

  const load = useCallback(async (only?: QueueArea) => {
    const list = only ? [only] : (key ? (key.split(',') as QueueArea[]) : [])
    // An area already shown keeps its rows while it refreshes.
    setStates((s) => ({ ...s, ...Object.fromEntries(list.filter((a) => s[a]?.status !== 'ok').map((a) => [a, { status: 'loading' } as AreaState])) }))
    await Promise.all(list.map(async (area) => {
      const run = (seq.current[area] = (seq.current[area] ?? 0) + 1)
      let next: AreaState
      try {
        const out = await opsApi.list(area)
        next = { status: 'ok', rows: out.cases ?? [], truncated: out.truncated === true }
      } catch (err) {
        next = stateOfError(err)
      }
      if (run !== seq.current[area]) return
      setStates((s) => ({ ...s, [area]: next }))
    }))
  }, [key])

  useEffect(() => { void load() }, [load])

  return { states, reload: load }
}

/** Every loaded case across the areas, soonest due first (no due time last). */
export function mergedRows(states: Record<string, AreaState>): QueueRow[] {
  const rows: QueueRow[] = []
  for (const [area, st] of Object.entries(states)) {
    if (st.status === 'ok') for (const r of st.rows) rows.push({ ...r, area: area as QueueArea })
  }
  return rows.sort((a, b) => (a.dueAt ?? Infinity) - (b.dueAt ?? Infinity) || a.caseId.localeCompare(b.caseId))
}
