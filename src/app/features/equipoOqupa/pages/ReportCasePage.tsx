import { useCallback, useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { AlertTriangle, EyeOff, ExternalLink, FileText, Lock, UserRound } from 'lucide-react'
import { BackLink, Button, ChoiceGroup, Select } from '@/app/components/ui'
import { ToastProvider, useToast } from '@/app/components/ui/Toast'
import { useSetPageMeta } from '@/app/components/shell/pageMetaContext'
import { OpsError, opsApi } from '../opsApi'
import { dueLabel } from '../opsWords'
import { takeResult } from '../takeWords'
import { DuePill, HeldByOther, Label, NoAccess, Panel, ServerError, SignInAgain, SomeoneWasFirst, ToolsOff } from '../components/QueueStates'
import { AuditNote, KindIcon } from '../components/TeamHomeBits'
import { MessagePreview } from '../ruc/RucDialogs'
import { whenLabel } from '../ruc/rucWords'
import { imageUrl } from '@/lib/imageUrl'
import { reportApi, type ReportCase, type ServerMessage } from '../reports/reportApi'
import { fetchAuthorisationFile, openBlob } from '../../ownerAuthorisation/ownerAuthorisationFile'
import { fileSub } from '../../ownerAuthorisation/ownerAuthorisationWords'
import { outcomeLine, reasonLabel, reportQueueHref, reportsLine, topReason, topReasonTitle } from '../reports/reportWords'

/**
 * PUB-35 — one report, or one owner takedown, to decide (concept M8,
 * w-ops-report, b-ops-outcomes), at /app/equipo-oqupa/reportes/:caseId.
 *
 * No client gate, as PUB-28's case page: the page always asks getReportCase,
 * which checks the Moderar area on the server, answers anyone else with
 * nothing and logs both the look and a refusal (spec 17 §15.2). Left: the
 * listing and its reports counted by reason — never who reported, never their
 * words. Right: the decisions the server offers now and, before anything is
 * sent, what each side receives in the server's own words (getReportCase
 * `messages`, built by the functions that send them). Only the holder decides
 * an open case; a removed listing can be shown again by anyone in Moderar.
 * Nobody decides about his own listing or one he reported.
 */
export default function ReportCasePage() {
  return (
    <ToastProvider>
      <ReportCaseView />
    </ToastProvider>
  )
}

type Load =
  | { status: 'loading' }
  | { status: 'ok'; c: ReportCase }
  | { status: 'denied' | 'off' | 'signin' | 'error' }

function loadStateOf(err: unknown): Load {
  const code = err instanceof OpsError ? err.code : 'internal'
  if (code === 'permission-denied' || code === 'invalid-argument') return { status: 'denied' }
  if (code === 'failed-precondition') return { status: 'off' }
  if (code === 'unauthenticated') return { status: 'signin' }
  return { status: 'error' }
}

type Decision = 'kept' | 'hidden' | 'restore'

function ReportCaseView() {
  const { caseId = '' } = useParams()
  useSetPageMeta({ title: 'Reportes y retiros' })
  const toast = useToast()
  const [load, setLoad] = useState<Load>({ status: 'loading' })
  const [busy, setBusy] = useState(false)
  const [first, setFirst] = useState<string | null>(null)
  const current = useRef(caseId)
  current.current = caseId

  const reload = useCallback(async () => {
    try {
      const c = await reportApi.get(caseId)
      if (current.current === caseId) setLoad({ status: 'ok', c })
    } catch (err) {
      if (current.current === caseId) setLoad(loadStateOf(err))
    }
  }, [caseId])

  useEffect(() => {
    setLoad({ status: 'loading' })
    setFirst(null)
    void reload()
  }, [reload])

  const run = async (fn: () => Promise<void>) => {
    setBusy(true)
    try {
      await fn()
    } catch (err) {
      toast.show({ kind: 'error', message: err instanceof OpsError ? err.message : 'No pudimos completar el pedido.' })
    } finally {
      setBusy(false)
      await reload()
    }
  }

  const take = (c: ReportCase, takeOver: boolean) => run(async () => {
    const said = takeResult(await opsApi.take(c.caseId, takeOver ? { takeOver: true, version: c.version } : {}))
    setFirst(said.first ?? null)
    if (!said.first) toast.show({ kind: said.kind, message: said.message })
  })

  const release = (c: ReportCase) => run(async () => {
    const out = await opsApi.release(c.caseId)
    toast.show(out.status === 'released'
      ? { kind: 'done', message: 'Devolviste el caso a la cola.' }
      : { kind: 'error', message: out.status === 'closed' ? 'Este caso ya se cerró.' : 'Ya no tienes este caso.' })
  })

  const decide = (c: ReportCase, decision: Decision, reason?: string) => run(async () => {
    const why = decision === 'hidden' ? reason : undefined
    const out = c.reviewToken
      ? await reportApi.decide(c.caseId, c.version, decision, why, c.reviewToken)
      : await reportApi.decide(c.caseId, c.version, decision, why)
    toast.show(outcomeLine(out, { otherHold: c.messages?.restore?.otherHold, rereview: !!c.rereview }))
  })

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <BackLink to={reportQueueHref}>Reportes y retiros</BackLink>
      <div className="mt-4">
        {load.status === 'loading' ? (
          <Panel aria-busy="true"><div className="h-48 animate-pulse rounded-[10px] bg-surface-muted" /></Panel>
        ) : load.status === 'denied' ? (
          <Panel><NoAccess /></Panel>
        ) : load.status === 'signin' ? (
          <Panel><SignInAgain /></Panel>
        ) : load.status === 'off' ? (
          <Panel><ToolsOff /></Panel>
        ) : load.status === 'error' ? (
          <Panel><ServerError onRetry={() => void reload()} /></Panel>
        ) : load.status === 'ok' ? (
          <CaseBody
            key={`${load.c.caseId}-${load.c.state}-${load.c.round}`}
            c={load.c}
            busy={busy}
            first={first}
            onTake={() => void take(load.c, false)}
            onTakeOver={() => void take(load.c, true)}
            onRelease={() => void release(load.c)}
            onDecide={(d, reason) => void decide(load.c, d, reason)}
          />
        ) : null}
      </div>
      <AuditNote />
    </div>
  )
}

function CaseBody({ c, busy, first, onTake, onTakeOver, onRelease, onDecide }: {
  c: ReportCase; busy: boolean; first: string | null
  onTake: () => void; onTakeOver: () => void; onRelease: () => void; onDecide: (d: Decision, reason?: string) => void
}) {
  const now = Date.now()
  const open = c.state === 'open'
  const mine = open && !!c.holder?.mine
  const due = dueLabel(c.dueAt, now)
  // RE-01: the publisher corrected a removed listing: it is reviewed again.
  const rereview = open && !!c.rereview
  // LST-10b: the re-review started by the owner's paper (sent after the removal), not by an edit.
  const paper = rereview && !!c.authorisation
  const title = paper ? 'Envió la autorización del dueño' : rereview ? 'Corregida por quien la publicó' : topReasonTitle(c.kind, c.reports.byReason)
  const n = c.reports.total
  const sub = paper
    ? 'La retiramos y quien la publicó envió la autorización del dueño. Léela y decide: no se muestra hasta que la apruebes'
    : rereview
    ? `La retiramos y quien la publicó la cambió${(c.rereview?.edits ?? 1) > 1 ? ` (${c.rereview?.edits} veces)` : ''}. Revísala de nuevo: no se muestra hasta que la apruebes`
    : c.kind === 'takedown'
      ? 'Un dueño pide retirar esta publicación'
      : `${n === 1 ? '1 reporte' : `${c.reports.truncated ? 'Más de ' : ''}${n} reportes`} sobre una publicación`

  return (
    <>
      <header className="flex flex-col gap-3 sm:flex-row sm:items-start">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <KindIcon kind={c.kind} />
          <div className="min-w-0">
            <h2 className="font-serif text-[28px] font-normal leading-9 text-ink [overflow-wrap:anywhere]">{title}</h2>
            <p className="text-[14.5px] text-ink-secondary">
              {sub}
              {c.round > 1 && !rereview ? ` · reabierto (vez ${c.round})` : ''}
            </p>
          </div>
        </div>
        {open && (
          <span className="self-start"><DuePill tone={due.tone}>{due.tone === 'later' ? `Vence ${due.text}` : due.text === 'Vencido' ? 'Vencido' : `Vence ${due.text.toLowerCase()}`}</DuePill></span>
        )}
      </header>

      <div className="mt-4 flex flex-col gap-3">
        {first && c.holder?.email === first && <SomeoneWasFirst email={first} />}
        {c.ownCase && (
          <p role="status" className="flex gap-2.5 rounded-[14px] bg-red-soft px-4 py-3 text-[14.5px] leading-5 text-ink">
            <AlertTriangle aria-hidden="true" className="mt-0.5 h-[18px] w-[18px] shrink-0 text-error-strong" strokeWidth={2.2} />
            <span><strong className="font-medium text-error-strong">No puedes decidir este caso:</strong> la publicación es tuya o la reportaste. Devuélvelo para que lo tome otra persona del equipo.</span>
          </p>
        )}
        {!open ? (
          <ClosedLine c={c} />
        ) : c.ownCase ? (
          mine ? (
            <div className="flex justify-end">
              <Button variant="outline" size="sm" isLoading={busy} onClick={onRelease}>Devolver</Button>
            </div>
          ) : null
        ) : mine ? (
          <div className="flex flex-col gap-3 rounded-[14px] bg-green-soft px-4 py-3 sm:flex-row sm:items-center">
            <span className="min-w-0 flex-1 text-[14.5px] text-ink"><strong className="font-medium">Lo tienes tú.</strong> Nadie más lo decide mientras lo tengas.</span>
            <Button variant="outline" size="sm" className="self-start sm:self-auto" isLoading={busy} onClick={onRelease}>Devolver</Button>
          </div>
        ) : c.holder ? (
          <HeldByOther email={c.holder.email} taking={busy} onTakeOver={onTakeOver} />
        ) : (
          <div className="flex flex-col gap-3 rounded-[14px] bg-surface-muted px-4 py-3 sm:flex-row sm:items-center">
            <span className="min-w-0 flex-1 text-[14.5px] text-ink"><strong className="font-medium">Nadie lo tiene.</strong> Tómalo para decidir.</span>
            <Button variant="main" size="sm" className="self-start sm:self-auto" isLoading={busy} onClick={onTake}>Tomar</Button>
          </div>
        )}
      </div>

      {/* Phone: the listing, then the decision, then the reports. Computer: the decision on the right. */}
      <div className={`mt-5 grid grid-cols-[minmax(0,1fr)] items-start gap-5 ${c.decisions.length > 0 ? 'lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:grid-rows-[auto_1fr]' : 'lg:grid-cols-2'}`}>
        <div className="lg:col-start-1 lg:row-start-1"><ListingCard c={c} /></div>
        {c.decisions.length > 0 && (
          <div className="lg:col-start-2 lg:row-span-2 lg:row-start-1"><DecisionCard c={c} mine={mine} busy={busy} onDecide={onDecide} /></div>
        )}
        <div className={`flex flex-col gap-5 ${c.decisions.length > 0 ? 'lg:col-start-1 lg:row-start-2' : ''}`}>
          <ReportsCard c={c} now={now} />
          {c.kind === 'takedown' && c.authorisation && <AuthorisationCard c={c} a={c.authorisation} now={now} />}
        </div>
      </div>
    </>
  )
}

// ── Left: the listing and what the reports say (counted) ────────────────────

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[110px_minmax(0,1fr)] gap-3 py-2.5 text-[14.5px] leading-5">
      <dt className="text-ink-secondary">{label}</dt>
      <dd className="text-ink [overflow-wrap:anywhere]">{children}</dd>
    </div>
  )
}

function ListingCard({ c }: { c: ReportCase }) {
  const l = c.listing
  return (
    <Panel aria-labelledby="rep-listing">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h3 id="rep-listing" className="font-serif text-[22px] font-normal text-ink">La publicación</h3>
        {l.exists && l.url && (
          <a href={l.url} target="_blank" rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center gap-1.5 font-sans text-sm font-medium text-secondary underline-offset-2 hover:underline">
            <ExternalLink aria-hidden="true" className="h-4 w-4" strokeWidth={2.2} />Ver la publicación
            <span className="sr-only">(se abre en otra pestaña)</span>
          </a>
        )}
      </div>
      {!l.exists ? (
        <p className="mt-2 text-[14.5px] text-ink-secondary">Quien la publicó la borró. Al decidir, el caso se cierra sin cambios.</p>
      ) : (
        <>
          <dl className="mt-2 divide-y divide-border">
            <Row label="Qué es">{l.label ?? '—'}</Row>
            <Row label="Precio"><span className="[font-variant-numeric:lining-nums_tabular-nums]">{l.price ?? '—'}</span></Row>
            <Row label="Estado">{l.statusWord ?? '—'}</Row>
          </dl>
          {l.held && (
            <p className="mt-3 flex gap-2.5 rounded-[14px] bg-surface-muted px-4 py-3 text-[14px] leading-5 text-ink">
              <EyeOff aria-hidden="true" className="mt-0.5 h-[18px] w-[18px] shrink-0 text-ink-secondary" strokeWidth={2.2} />
              <span><strong className="font-medium">Ya no se muestra en Oqupa.</strong> {l.heldReason ? `Motivo: «${reasonLabel(l.heldReason)}». ` : ''}Quien la publicó no puede volver a activarla.</span>
            </p>
          )}
          {l.review && <Corrected review={l.review} />}
        </>
      )}
      <p className="mt-3 flex gap-2 text-[13px] leading-[18px] text-ink-secondary">
        <Lock aria-hidden="true" className="mt-px h-3.5 w-3.5 shrink-0" strokeWidth={2.2} />
        Ves la zona, nunca la dirección.
      </p>
    </Panel>
  )
}

/** RE-01: what the publisher's listing says now — its words and photos (never the street). */
function Corrected({ review }: { review: { description: string | null; photoKeys: string[]; contactNotes?: string | null; photoUrls?: string[] } }) {
  const photos = [...review.photoKeys.map((k) => ({ key: k, src: imageUrl.thumbnail(k), href: imageUrl.fullSize(k) })),
    ...(review.photoUrls ?? []).map((u) => ({ key: u, src: u, href: u }))]
  return (
    <section aria-labelledby="rep-corrected" className="mt-4">
      <h4 id="rep-corrected" className="font-sans text-sm font-medium uppercase tracking-[0.4px] text-ink-secondary">Cómo está ahora</h4>
      <p className="mt-2 whitespace-pre-line text-[14.5px] leading-[22px] text-ink [overflow-wrap:anywhere]">{review.description || 'Sin descripción.'}</p>
      {review.contactNotes && <p className="mt-2 text-[14px] leading-5 text-ink-secondary">Nota de contacto: {review.contactNotes}</p>}
      {photos.length > 0 && (
        <ul aria-label="Fotos" className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4">
          {photos.map((p) => (
            <li key={p.key}>
              <a href={p.href} target="_blank" rel="noopener noreferrer" className="block">
                <img src={p.src} alt="" className="aspect-[4/3] w-full rounded-[10px] object-cover" />
              </a>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function ReportsCard({ c, now }: { c: ReportCase; now: number }) {
  const r = c.reports
  const reasons = Object.entries(r.byReason).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
  const when = (ms: number | null) => whenLabel(ms, now).replace(/^Hoy/, 'hoy').replace(/^Ayer/, 'ayer')
  return (
    <Panel aria-labelledby="rep-reports">
      <h3 id="rep-reports" className="font-serif text-[22px] font-normal text-ink">{c.kind === 'takedown' ? 'El pedido' : 'Los reportes'}</h3>
      <p className="mt-1 text-[14.5px] text-ink">{reportsLine({ total: r.total, accounts: r.accounts, guests: r.guests, more: r.truncated })}</p>
      {reasons.length > 0 && (
        <ul aria-label="Motivos" className="mt-3 divide-y divide-border">
          {reasons.map(([code, count]) => (
            <li key={code} className="flex items-center justify-between gap-3 py-2.5 text-[14.5px]">
              <span className="text-ink">{reasonLabel(code)}</span>
              <span className="font-sans font-medium text-ink [font-variant-numeric:lining-nums_tabular-nums]">{count}</span>
            </li>
          ))}
        </ul>
      )}
      <dl className="mt-1 divide-y divide-border border-t border-border">
        {typeof r.first === 'number' && <Row label="El primero">{when(r.first)}</Row>}
        {typeof r.last === 'number' && r.total > 1 && <Row label="El último">{when(r.last)}</Row>}
        {r.repeats > 0 && <Row label="Repetidos">{r.repeats === 1 ? '1, de una cuenta que ya había reportado' : `${r.repeats}, de cuentas que ya habían reportado`}</Row>}
        {c.history.length > 0 && (
          <Row label="Antes">
            {c.history.map((h, i) => <span key={i} className="block">{historyLine(h)}{typeof h.at === 'number' ? ` · ${when(h.at)}` : ''}</span>)}
          </Row>
        )}
      </dl>
      <p className="mt-3 flex gap-2 text-[13px] leading-[18px] text-ink-secondary">
        <UserRound aria-hidden="true" className="mt-px h-3.5 w-3.5 shrink-0" strokeWidth={2.2} />
        Quien reporta nunca se nombra: ni aquí ni en ningún correo.
      </p>
    </Panel>
  )
}

/**
 * LST-10b: the owner's written authorisation, sent by the publisher from the email's page. The file is private:
 * the server checks the Moderar area, logs the opening and hands the bytes back; nothing is linked.
 */
function AuthorisationCard({ c, a, now }: { c: ReportCase; a: NonNullable<ReportCase['authorisation']>; now: number }) {
  const toast = useToast()
  const [opening, setOpening] = useState(false)
  const kind = a.contentType === 'application/pdf' ? 'pdf' : 'photo'
  const when = (ms: number | null) => whenLabel(ms, now).replace(/^Hoy/, 'hoy').replace(/^Ayer/, 'ayer')
  const open = async () => {
    if (opening) return
    setOpening(true)
    try {
      const f = await fetchAuthorisationFile(c.caseId)
      if (!openBlob(f)) toast.show({ kind: 'error', message: 'No pudimos abrir el archivo. Revisa que tu navegador permita ventanas nuevas.' })
    } catch (err) {
      toast.show({ kind: 'error', message: err instanceof OpsError ? err.message : 'No pudimos abrir el archivo.' })
    } finally {
      setOpening(false)
    }
  }
  return (
    <Panel aria-labelledby="rep-authorisation" data-testid="rep-authorisation">
      <h3 id="rep-authorisation" className="font-serif text-[22px] font-normal text-ink">La autorización del dueño</h3>
      <p className="mt-1 text-[14.5px] text-ink">Quien publicó la envió{typeof a.sentAt === 'number' ? ` ${when(a.sentAt)}` : ''}. Léela antes de decidir.</p>
      <div className="mt-3 flex items-center gap-3 rounded-[14px] bg-surface-muted px-3.5 py-3">
        <FileText aria-hidden="true" className="h-5 w-5 shrink-0 text-secondary" strokeWidth={1.9} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[14.5px] font-medium text-ink">{a.name}</span>
          <span className="block text-[13px] text-ink-secondary">{fileSub(kind, a.size)}</span>
        </span>
        <Button variant="outline" size="sm" isLoading={opening} onClick={() => void open()}>Abrir</Button>
      </div>
      <p className="mt-3 flex gap-2 text-[13px] leading-[18px] text-ink-secondary">
        <Lock aria-hidden="true" className="mt-px h-3.5 w-3.5 shrink-0" strokeWidth={2.2} />
        Es privada: solo Moderar la ve, y cada vez que la abres queda anotado.
      </p>
    </Panel>
  )
}

function historyLine(h: { outcome: string | null }): string {
  if (h.outcome === 'kept') return 'Se decidió que no había problema'
  if (h.outcome === 'hidden') return 'Se retiró'
  if (h.outcome === 'void') return 'Se cerró sin cambios'
  return 'Se cerró'
}

function ClosedLine({ c }: { c: ReportCase }) {
  const text = c.outcome === 'hidden'
    ? (c.restored ? 'Se retiró y ya volvió a mostrarse. El caso está cerrado.' : null)
    : c.outcome === 'restored' ? 'Se corrigió y volvió a mostrarse. El caso está cerrado.'
    : c.outcome === 'kept' ? 'Sigue publicada: se decidió que no había problema. El caso está cerrado.'
      : c.outcome === 'void' ? 'Quien la publicó la borró. El caso se cerró sin cambios.'
        : 'Este caso está cerrado.'
  if (text === null) {
    return (
      <p role="status" className="flex gap-2.5 rounded-[14px] bg-surface-muted px-4 py-3 text-[14.5px] leading-5 text-ink">
        <EyeOff aria-hidden="true" className="mt-0.5 h-[18px] w-[18px] shrink-0 text-ink-secondary" strokeWidth={2.2} />
        <span><strong className="font-medium">Retirada por {c.listing.heldReason ? `«${reasonLabel(c.listing.heldReason)}»` : 'el equipo'}.</strong> Si quien la publicó la corrigió o respondió, puedes volver a mostrarla.</span>
      </p>
    )
  }
  return (
    <p role="status" className="rounded-[14px] bg-surface-muted px-4 py-3 text-[14.5px] leading-5 text-ink">{text}</p>
  )
}

// ── Right: the decision and what each side receives ─────────────────────────

const OPTIONS: Record<Decision, { title: string; description: string }> = {
  hidden: { title: 'Retirar la publicación', description: 'Sale de Oqupa con el motivo. No se borra: quien la publicó puede corregirla.' },
  kept: { title: 'No hay problema', description: 'Sigue publicada. Cerramos los reportes.' },
  restore: { title: 'Volver a mostrarla', description: 'Vuelve como estaba antes del retiro.' },
}

const ACTION: Record<Decision, string> = {
  hidden: 'Retirar y avisar',
  kept: 'Cerrar y avisar',
  restore: 'Volver a mostrar y avisar',
}

// RE-01: the same two decisions, worded for a corrected listing.
const REREVIEW_OPTIONS: Record<Decision, { title: string; description: string }> = {
  ...OPTIONS,
  restore: { title: 'Aprobar la corrección', description: 'Vuelve a mostrarse como estaba antes del retiro.' },
  hidden: { title: 'Sigue retirada', description: 'No se muestra. Quien la publicó recibe el motivo y puede corregirla otra vez.' },
}

const REREVIEW_ACTION: Record<Decision, string> = {
  ...ACTION,
  restore: 'Aprobar y avisar',
  hidden: 'Mantener retirada y avisar',
}

function Preview({ who, message }: { who: string; message: ServerMessage }) {
  return <MessagePreview who={who} message={{ subject: message.subject, body: message.paragraphs, button: message.button ?? undefined }} />
}

function Nothing({ children }: { children: React.ReactNode }) {
  return <p className="font-serif text-[14px] font-light italic text-ink-tertiary">{children}</p>
}

function DecisionCard({ c, mine, busy, onDecide }: {
  c: ReportCase; mine: boolean; busy: boolean; onDecide: (d: Decision, reason?: string) => void
}) {
  const rereview = c.state === 'open' && !!c.rereview
  // RE-01: on a re-review, approving comes first.
  const offered = ((rereview ? ['restore', 'hidden'] : ['hidden', 'kept', 'restore']) as Decision[]).filter((d) => c.decisions.includes(d))
  const [choice, setChoice] = useState<Decision>(offered[0] ?? 'kept')
  const options = rereview ? (c.authorisation ? { ...REREVIEW_OPTIONS, restore: { title: 'Aprobar la autorización', description: REREVIEW_OPTIONS.restore.description } } : REREVIEW_OPTIONS) : OPTIONS
  const actions = rereview ? REREVIEW_ACTION : ACTION
  // RE-01: a re-review starts on the reason it was removed for.
  const [reason, setReason] = useState(() => (rereview && c.listing.heldReason && c.reasons.includes(c.listing.heldReason)
    ? c.listing.heldReason
    : topReason(c.reports.byReason, c.reasons)))
  const m = c.messages
  const isRestore = choice === 'restore'

  const why = c.ownCase ? 'Lo decide otra persona del equipo.'
    : (!isRestore || rereview) && !mine ? 'Tómalo para decidir.'
      : undefined

  const reporters = choice === 'hidden' ? m?.hidden?.reporters : choice === 'kept' ? m?.kept?.reporters : null
  const publisher = choice === 'hidden' ? m?.hidden?.publisherByReason[reason] : choice === 'restore' ? m?.restore?.publisher : null

  return (
    <Panel aria-labelledby="rep-decision" className="self-start">
      <Label as="h3" id="rep-decision">Decisión</Label>
      {offered.length > 1 ? (
        <ChoiceGroup<Decision>
          label="Decisión"
          wide
          className="mt-2"
          value={choice}
          onChange={setChoice}
          options={offered.map((d) => ({ value: d, ...options[d] }))}
        />
      ) : (
        <p className="mt-2 text-[14.5px] text-ink"><strong className="font-medium">{options[choice].title}.</strong> {options[choice].description}</p>
      )}

      {choice === 'hidden' && (
        <div className="mt-4">
          <Select
            label="Motivo que verá quien la publicó"
            id="rep-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            options={c.reasons.map((code) => ({ value: code, label: reasonLabel(code) }))}
          />
        </div>
      )}

      <div className="mt-5 flex flex-col gap-4">
        {publisher ? (
          <>
            <Preview who="quien la publicó" message={publisher} />
            <Nothing>Solo si su correo está verificado.</Nothing>
          </>
        ) : choice === 'kept' ? (
          <Nothing>Quien la publicó no recibe nada: su publicación no cambia.</Nothing>
        ) : isRestore && m?.restore?.otherHold ? (
          <Nothing>Otro caso también la retiene: sigue sin mostrarse y quien la publicó no recibe nada todavía.</Nothing>
        ) : null}
        {reporters ? (
          <>
            <Preview who="cada persona que reportó" message={reporters} />
            <Nothing>{c.reports.guests > 0 ? 'Solo a correos verificados. Quienes reportaron sin cuenta no reciben nada.' : 'Solo a correos verificados.'}</Nothing>
          </>
        ) : isRestore ? (
          <Nothing>Quienes reportaron no reciben nada.</Nothing>
        ) : null}
      </div>

      <Button
        variant={choice === 'hidden' ? 'destructive' : 'main'}
        className="mt-5 w-full"
        isLoading={busy}
        disabled={!!why}
        reason={why}
        onClick={() => onDecide(choice, choice === 'hidden' ? reason : undefined)}
      >
        {actions[choice]}
      </Button>
      {choice === 'hidden' && (
        <p className="mt-2 text-[13px] leading-[18px] text-ink-secondary">Si responde al correo, ábrelo desde Reportes y retiros con el enlace de la publicación.</p>
      )}
    </Panel>
  )
}
