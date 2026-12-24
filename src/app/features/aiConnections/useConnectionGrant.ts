// IA-22 — one connection and its grant, for the two edit pages: the list row (state, provider, account) and the
// grant read (what she gave, her inmobiliaria's cap, the version to save against).
import { useEffect, useState } from 'react'
import { readGrant } from './aiConnectionsService'
import type { ConnectionRow, GrantRead } from './aiConnectionsModel'
import { useConnections } from './useConnections'

export type Loaded =
  | { kind: 'loading' }
  | { kind: 'missing'; message: string }
  | { kind: 'ready'; row: ConnectionRow; grant: GrantRead }

export function useConnectionGrant(uid: string | null, id: string): Loaded {
  const { state } = useConnections(uid)
  // The grant belongs to the id it was read for: going from one connection to another never shows the first one's.
  const [read, setRead] = useState<{ id: string; grant: GrantRead | 'failed' } | null>(null)
  useEffect(() => {
    if (!uid || !id) return
    let alive = true
    setRead(null)
    void readGrant(uid, id).then((r) => { if (alive) setRead({ id, grant: r.ok ? r.value : 'failed' }) })
    return () => { alive = false }
  }, [uid, id])
  const grant = read && read.id === id ? read.grant : null

  if (state.kind === 'failed') return { kind: 'missing', message: state.message }
  if (state.kind === 'loading' || grant === null) return { kind: 'loading' }
  const row = state.rows.find((r) => r.connectionId === id)
  if (!row || grant === 'failed') return { kind: 'missing', message: '' }
  return { kind: 'ready', row, grant }
}
