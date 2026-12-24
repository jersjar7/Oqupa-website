// STU-WEB-PROJ — the Rehacer panel on the video page, in every state of concept board b-z-ea-v-rehacer: «2 cambios gratis»,
// «1 cambio gratis», «Sin cambios gratis» (the next change is a new video), «Rehaciendo tu video…» and «No pudimos rehacer tu video».
// One free change is used up only when a new version is DELIVERED; a failed one gives nothing away (the server counts, not this panel).
import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { LoaderCircle, RefreshCw, AlertTriangle } from 'lucide-react'
import ErrorLine from '@/app/components/ui/ErrorLine'
import { FOCUS_RING } from '@/app/components/ui/states'
import { newReviseKeys, reviseVideo, type Ctx, type ProjectDetail, type ReviseKeys } from '../projectsApi'
import { currentVideo, nextVersionNumber, readyVersions, type RedoPanel } from '../projectsLib'
import { CREATE_PATH, REDO } from '../projectsWords'

const CARD = 'rounded-[20px] bg-white p-5 shadow-light'
const BTN = `inline-flex h-12 w-full cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-full bg-secondary px-4 font-sans text-sm font-bold uppercase tracking-[1px] text-white hover:bg-green-d disabled:cursor-not-allowed disabled:opacity-60 ${FOCUS_RING}`

function Head({ pill }: { pill: string }) {
  const none = pill === REDO.none
  return (
    <div className="flex items-center justify-between gap-3">
      <h2 className="font-sans text-xl font-medium leading-7 text-ink">{REDO.title}</h2>
      <span className={`rounded-full px-3 py-1 font-sans text-[11px] font-medium uppercase tracking-[1px] ${none ? 'bg-surface-muted text-ink-secondary' : 'bg-green-soft text-green-d'}`}>{pill}</span>
    </div>
  )
}

export default function RehacerPanel({ ctx, project, panel, onChanged }: { ctx: Ctx; project: ProjectDetail; panel: RedoPanel; onChanged: () => Promise<void> }) {
  const [line, setLine] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // The keys of one attempt are kept until the answer is known, so a retry after a lost answer is the same request.
  const keys = useRef<ReviseKeys | null>(null)
  const parent = currentVideo(project)?.version.versionId ?? null

  async function send() {
    if (busy || !parent) return
    setBusy(true)
    setError(null)
    keys.current ??= newReviseKeys()
    const out = await reviseVideo(ctx, { projectId: project.projectId, parentVersionId: parent, userLine: line }, keys.current)
    if (out.ok || out.code !== 'error') keys.current = null // a refusal or a start is final; only a lost answer keeps the keys
    if (!out.ok) setError(out.message)
    await onChanged()
    setBusy(false)
  }

  if (panel.kind === 'used') {
    return (
      <section aria-label={REDO.title} className={CARD}>
        <Head pill={REDO.none} />
        <p className="mt-3 font-sans text-base leading-6 text-ink">{REDO.used}</p>
        <p className="mt-2 font-sans text-base leading-6 text-ink-secondary">
          {REDO.usedNew}{' '}
          <Link to={CREATE_PATH} className={`rounded font-medium text-secondary underline underline-offset-[3px] ${FOCUS_RING}`}>{REDO.usedNewLink}</Link>
        </p>
      </section>
    )
  }
  if (panel.kind === 'running') {
    return (
      <section aria-label={REDO.title} className={CARD}>
        <Head pill={REDO.free(panel.left)} />
        <p role="status" className="mt-3 flex items-center gap-2 font-sans text-base leading-6 text-ink">
          <LoaderCircle aria-hidden="true" className="h-5 w-5 animate-spin text-secondary motion-reduce:animate-none" />{REDO.running}
        </p>
        <p className="mt-1 font-sans text-base leading-6 text-ink-secondary">{REDO.runningLine}</p>
      </section>
    )
  }
  if (panel.kind === 'failed') {
    return (
      <section aria-label={REDO.title} className={CARD}>
        <Head pill={REDO.free(panel.left)} />
        <p role="alert" className="mt-3 flex items-start gap-2.5 rounded-[14px] bg-red-soft px-4 py-3 font-sans text-base leading-6 text-ink">
          <AlertTriangle aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-error-strong" />{REDO.failed}
        </p>
        {error && <ErrorLine className="mt-3">{error}</ErrorLine>}
        <button type="button" disabled={busy} onClick={() => { void send() }} className={`${BTN} mt-4`}>
          <RefreshCw aria-hidden="true" className="h-[18px] w-[18px]" />{busy ? REDO.sending : REDO.retry}
        </button>
      </section>
    )
  }
  const next = nextVersionNumber(project)
  const previous = readyVersions(project)[0]?.number ?? next - 1
  const more = readyVersions(project).length > 1
  return (
    <section aria-label={REDO.title} className={CARD}>
      <Head pill={REDO.free(panel.left)} />
      <form className="mt-4" onSubmit={(e) => { e.preventDefault(); void send() }}>
        <label htmlFor="redo-line" className="block font-sans text-base font-medium leading-6 text-ink">{REDO.what} <span className="font-normal text-ink-secondary">{REDO.optional}</span></label>
        <input id="redo-line" type="text" value={line} maxLength={100} autoComplete="off" disabled={busy} placeholder={REDO.example}
          aria-describedby={error ? 'redo-error' : 'redo-count'} onChange={(e) => setLine(e.target.value)}
          className={`mt-2 h-14 w-full rounded-[14px] border-[1.5px] border-separator bg-white px-4 font-sans text-base text-ink placeholder:text-ink-secondary ${FOCUS_RING}`} />
        <p id="redo-count" className="mt-1 text-right font-sans text-sm text-ink-secondary">{REDO.count(line.length)}</p>
        {error && <ErrorLine id="redo-error" className="mt-2">{error}</ErrorLine>}
        <button type="submit" disabled={busy} className={`${BTN} mt-3`}>{busy ? REDO.sending : REDO.action}</button>
        <p className="mt-3 text-center font-sans text-sm leading-5 text-ink-secondary">{REDO.saves(next, previous, more)}</p>
      </form>
    </section>
  )
}
