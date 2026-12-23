import { useCallback, useEffect, useState } from 'react'
import { Button, Card, Spinner } from '@/app/components/ui'
import AiLimitForm from './AiLimitForm'
import { readStudioSettings, setAiLimit } from './studioSettingsService'
import { AI_LIMIT_WORDS as W } from './studioSettingsWords'

/**
 * «Límite de gasto mensual de tus IA» (w-ea-conexiones): the person's one shared limit, with this month's use, and
 * CAMBIAR LÍMITE. It is the same limit she was offered when she connected; changing it (to 0 included) counts at once.
 */
export default function AiLimitCard({ uid, accountKey }: { uid: string; accountKey: string }) {
  const [state, setState] = useState<{ kind: 'loading' } | { kind: 'failed' } | { kind: 'ready'; limit: number; spent: number }>({ kind: 'loading' })
  const [editing, setEditing] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    const r = await readStudioSettings(uid, accountKey)
    setState(r.ok ? { kind: 'ready', limit: r.value.aiLimit.creditsPerMonth, spent: r.value.aiLimit.spent } : { kind: 'failed' })
  }, [uid, accountKey])
  useEffect(() => { void load() }, [load])

  async function save() {
    if (editing === null || busy) return
    setBusy(true)
    setError(null)
    const r = await setAiLimit(uid, accountKey, editing)
    setBusy(false)
    if (!r.ok) { setError(r.message || W.saveFailed); return }
    setEditing(null)
    await load()
  }

  return (
    <Card padding="none" className="p-5 md:p-6" data-testid="ai-limit-card">
      <h2 className="font-sans text-base font-medium text-ink">{W.cardTitle}</h2>
      <p className="mt-1 font-sans text-sm leading-5 text-ink-secondary">{W.cardIntro}</p>
      {state.kind === 'loading' && <div className="mt-4"><Spinner size="md" /></div>}
      {state.kind === 'failed' && (
        <p role="alert" className="mt-4 text-sm text-error-strong">
          {W.loadFailed}{' '}
          <button type="button" className="underline underline-offset-[3px]" onClick={() => { setState({ kind: 'loading' }); void load() }}>Reintentar</button>
        </p>
      )}
      {state.kind === 'ready' && editing === null && (
        <>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <p className="flex flex-wrap items-baseline gap-x-2 font-sans text-sm text-ink-secondary">
              <span className="font-serif text-[34px] font-normal leading-none text-secondary" data-testid="ai-limit-value">{state.limit}</span>
              <span>{W.unit}</span>
              <span className="ml-1">{W.used} {state.spent}</span>
            </p>
            <Button type="button" variant="outline" size="sm" onClick={() => { setError(null); setEditing(state.limit) }}>{W.change}</Button>
          </div>
          {state.limit === 0 && <p className="mt-3 font-sans text-sm leading-5 text-ink-secondary">{W.cardZeroInfo}</p>}
        </>
      )}
      {state.kind === 'ready' && editing !== null && (
        <div className="mt-4">
          <AiLimitForm value={editing} onChange={setEditing} disabled={busy} showFine={false} />
          {error && <p role="alert" className="mt-3 text-sm text-error-strong">{error}</p>}
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Button type="button" variant="main" size="sm" isLoading={busy} disabled={busy} onClick={() => void save()}>{W.save}</Button>
            <button type="button" disabled={busy} onClick={() => { setEditing(null); setError(null) }} className="min-h-11 rounded-sm px-2 font-sans text-[15px] font-medium text-secondary hover:text-secondary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary disabled:opacity-50">{W.cancel}</button>
          </div>
        </div>
      )}
    </Card>
  )
}
