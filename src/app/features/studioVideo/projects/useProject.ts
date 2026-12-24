// STU-WEB-PROJ — loads one project and keeps it fresh while something is being made (a first video or a re-edit): the page
// "updates by itself from the same record" (storyboard Paso 5). Polls every 8 s while working, never otherwise.
import { useCallback, useEffect, useRef, useState } from 'react'
import { readProject, type Ctx, type Failure, type ProjectDetail } from './projectsApi'
import { redoPanel } from './projectsLib'

export const POLL_MS = 8000

export type ProjectState =
  | { status: 'loading' }
  | { status: 'error'; failure: Failure }
  | { status: 'ok'; project: ProjectDetail }

const isWorking = (p: ProjectDetail): boolean => p.status === 'running' || redoPanel(p)?.kind === 'running'

export function useProject(ctx: Ctx, projectId: string): { state: ProjectState; reload: () => Promise<void> } {
  const [state, setState] = useState<ProjectState>({ status: 'loading' })
  const alive = useRef(true)
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])

  const reload = useCallback(async () => {
    const out = await readProject(ctx, projectId)
    if (!alive.current) return
    // A failed refresh keeps what she is looking at; only the first read shows an error.
    setState((prev) => (out.ok ? { status: 'ok', project: out.project } : prev.status === 'ok' ? prev : { status: 'error', failure: out }))
  }, [ctx.uid, ctx.accountKey, projectId]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { setState({ status: 'loading' }); void reload() }, [reload])

  const working = state.status === 'ok' && isWorking(state.project)
  useEffect(() => {
    if (!working) return
    const t = setInterval(() => { void reload() }, POLL_MS)
    return () => clearInterval(t)
  }, [working, reload])

  return { state, reload }
}
