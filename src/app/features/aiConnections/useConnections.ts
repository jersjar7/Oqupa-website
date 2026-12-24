// IA-22 — her list of connections, loaded once per page and reloaded after a change.
import { useCallback, useEffect, useRef, useState } from 'react'
import { listConnections } from './aiConnectionsService'
import type { ConnectionRow } from './aiConnectionsModel'

export type ConnectionsState =
  | { kind: 'loading' }
  | { kind: 'failed'; message: string }
  | { kind: 'ready'; rows: ConnectionRow[] }

export function useConnections(uid: string | null | undefined): { state: ConnectionsState; reload: () => Promise<void> } {
  const [state, setState] = useState<ConnectionsState>({ kind: 'loading' })
  const alive = useRef(true)
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])

  const reload = useCallback(async () => {
    if (!uid) return
    const r = await listConnections(uid)
    if (!alive.current) return
    setState(r.ok ? { kind: 'ready', rows: r.value } : { kind: 'failed', message: r.message })
  }, [uid])

  useEffect(() => { void reload() }, [reload])
  return { state, reload }
}
