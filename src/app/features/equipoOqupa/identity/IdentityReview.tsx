import { useCallback, useEffect, useRef, useState } from 'react'
import { ExternalLink, ImageOff, ShieldCheck, CircleCheck, UserRound, Info } from 'lucide-react'
import { Button, ChoiceGroup } from '@/app/components/ui'
import { ToastProvider, useToast } from '@/app/components/ui/Toast'
import { OpsError, opsApi } from '../opsApi'
import { dueLabel } from '../opsWords'
import { takeResult } from '../takeWords'
import {
  DiditNotDeleted, DuePill, HeldByOther, Label, NoAccess, Panel, ServerError, SignInAgain, SomeoneWasFirst, ToolsOff,
} from '../components/QueueStates'
import { MessagePreview } from '../ruc/RucDialogs'
import { whenLabel } from '../ruc/rucWords'
import { identityApi, type Decision, type IdentityCase } from './identityApi'
import {
  autoDeleteLine, CHOICES, decisionOfOutcome, decisionWord, identityMessage, identityOutcomeLine, outcomeWord, purposeLine,
} from './identityWords'

/**
 * PUB-30 — one identity review (concept M7 «decidir», M8 «fotos borradas»):
 * a person asked for a human look after a failed Didit check. The reviewer
 * opens the photos AT DIDIT (a link; nothing passes through Oqupa — TEAM-03),
 * compares them with what the person typed, and decides one of three outcomes,
 * each showing the exact email before it goes. After the decision Oqupa asks
 * Didit to delete the session; the slots read «borrada en Didit» only once
 * Didit confirmed it (the server says so in `photosDeleted`).
 *
 * No client gate: getIdentityReviewCase checks the Identidad area on the
 * server, answers anyone else with nothing and logs the look. Only the holder
 * decides, on the version she saw; a check about herself is refused by the
 * server and said here first.
 */
export default function IdentityReview({ caseId }: { caseId: string }) {
  return (
    <ToastProvider>
      <IdentityReviewView caseId={caseId} />
    </ToastProvider>
  )
}

type Load =
  | { status: 'loading' }
  | { status: 'ok'; c: IdentityCase }
  | { status: 'denied' | 'off' | 'signin' | 'error' }

function loadStateOf(err: unknown): Load {
  const code = err instanceof OpsError ? err.code : 'internal'
  if (code === 'permission-denied' || code === 'invalid-argument') return { status: 'denied' }
  if (code === 'failed-precondition') return { status: 'off' }
  if (code === 'unauthenticated') return { status: 'signin' }
  return { status: 'error' }
}

function IdentityReviewView({ caseId }: { caseId: string }) {
  const toast = useToast()
  const [load, setLoad] = useState<Load>({ status: 'loading' })
  const [busy, setBusy] = useState(false)
  const [first, setFirst] = useState<string | null>(null)
  const current = useRef(caseId)
  current.current = caseId
  const inflight = useRef(false)

  const reload = useCallback(async () => {
    try {
      const c = await identityApi.get(caseId)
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
    if (inflight.current) return
    inflight.current = true
    setBusy(true)
    try {
      await fn()
    } catch (err) {
      toast.show({ kind: 'error', message: err instanceof OpsError ? err.message : 'No pudimos completar el pedido.' })
    } finally {
      inflight.current = false
      setBusy(false)
      await reload()
    }
  }

  const take = (c: IdentityCase, takeOver: boolean) => run(async () => {
    const said = takeResult(await opsApi.take(c.caseId, takeOver ? { takeOver: true, version: c.version } : {}))
    setFirst(said.first ?? null)
    if (!said.first) toast.show({ kind: said.kind, message: said.message })
  })

  const release = (c: IdentityCase) => run(async () => {
    const out = await opsApi.release(c.caseId)
    toast.show(out.status === 'released'
      ? { kind: 'done', message: 'Devolviste el caso a la cola.' }
      : { kind: 'error', message: out.status === 'closed' ? 'Este caso ya se cerró.' : 'Ya no tienes este caso.' })
  })

  const decide = (c: IdentityCase, d: Decision) => run(async () => {
    toast.show(identityOutcomeLine(await identityApi.decide(c, d)))
  })

  if (load.status === 'loading') return <div aria-busy="true" className="h-40 animate-pulse rounded-[10px] bg-surface-muted" />
  if (load.status === 'denied') return <Panel><NoAccess /></Panel>
  if (load.status === 'signin') return <Panel><SignInAgain /></Panel>
  if (load.status === 'off') return <Panel><ToolsOff /></Panel>
  if (load.status !== 'ok') return <Panel><ServerError onRetry={() => void reload()} /></Panel>
  return (
    <CaseBody
      key={`${load.c.caseId}:${load.c.version}`}
      c={load.c} busy={busy} first={first}
      onTake={() => void take(load.c, false)} onTakeOver={() => void take(load.c, true)}
      onRelease={() => void release(load.c)} onDecide={(d) => void decide(load.c, d)}
    />
  )
}

function CaseBody({ c, busy, first, onTake, onTakeOver, onRelease, onDecide }: {
  c: IdentityCase; busy: boolean; first: string | null
  onTake: () => void; onTakeOver: () => void; onRelease: () => void; onDecide: (d: Decision) => void
}) {
  const now = Date.now()
  const open = c.state === 'open'
  const mine = open && !!c.holder?.mine
  const due = dueLabel(c.dueAt, now)
  const [choice, setChoice] = useState<Decision | null>(null)
  return (
    <div>
      <header className="flex flex-col gap-3 sm:flex-row sm:items-start">
        <div className="min-w-0 flex-1">
          <h2 className="font-serif text-[28px] font-normal leading-9 text-ink">Revisión de identidad</h2>
          <p className="text-[14.5px] text-ink-secondary">
            <span>{purposeLine(c.purpose, c.subjectLabel)}</span>
            {typeof c.openedAt === 'number' ? <span> · pidió una persona {whenLabel(c.openedAt, now).replace(/^Hoy/, 'hoy').replace(/^Ayer/, 'ayer')}</span> : null}
          </p>
        </div>
        {open && !c.pendingDecision && (
          <span className="self-start">
            <DuePill tone={due.tone}>{due.text === 'Vencido' ? 'Vencido' : `Vence ${due.text.toLowerCase()}`}</DuePill>
          </span>
        )}
        {!open && (
          <span className="inline-flex h-7 items-center gap-1.5 self-start rounded-full bg-green-soft px-2.5 font-sans text-[13px] font-medium uppercase tracking-[0.3px] text-green-d">
            <CircleCheck aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={2.4} />Resuelto
          </span>
        )}
      </header>

      {open && !c.pendingDecision && (
        <p className="mt-4 flex gap-2.5 rounded-[14px] bg-yellow-soft px-4 py-3 text-[14.5px] leading-5 text-ink">
          <ShieldCheck aria-hidden="true" className="mt-0.5 h-[18px] w-[18px] shrink-0" strokeWidth={2.2} />
          <span>
            Las fotos se ven en Didit y no pasan ni se guardan en Oqupa. Se borran cuando decides
            {c.autoDeleteAt ? `; si nadie decide, se borran solas el ${autoDeleteLine(c.autoDeleteAt)}.` : '.'}
          </span>
        </p>
      )}

      <div className="mt-4 flex flex-col gap-3">
        {c.deleteStuck && <DiditNotDeleted />}
        {first && c.holder?.email === first && <SomeoneWasFirst email={first} />}
        {!open ? null : c.pendingDecision ? null : c.ownCase ? (
          <div role="status" className="flex flex-col gap-3 rounded-[14px] bg-yellow-soft px-4 py-3 sm:flex-row sm:items-center">
            <span className="flex min-w-0 flex-1 gap-2.5 text-[14.5px] leading-5 text-ink">
              <UserRound aria-hidden="true" className="mt-0.5 h-[18px] w-[18px] shrink-0" strokeWidth={2.2} />
              <span><strong className="font-medium">Este caso es sobre ti.</strong> Otra persona del área lo decide.</span>
            </span>
            {mine && <Button variant="outline" size="sm" className="self-start sm:self-auto" isLoading={busy} onClick={onRelease}>Devolver</Button>}
          </div>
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

      <div className="mt-5 grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="flex flex-col gap-5">
          <PhotosCard c={c} />
          {open && <TypedCard c={c} />}
        </div>
        {!open ? <ClosedCard c={c} /> : c.pendingDecision ? <PendingCard c={c} /> : (
          <DecisionCard c={c} mine={mine} busy={busy} choice={choice} setChoice={setChoice} onDecide={onDecide} />
        )}
      </div>
    </div>
  )
}

/** The link to Didit's console, only when it really is https at business.didit.me (the server builds it; checked again here). */
function safeDiditUrl(u: string | null): string | null {
  if (!u) return null
  try {
    const url = new URL(u)
    return url.protocol === 'https:' && url.hostname === 'business.didit.me' ? url.toString() : null
  } catch {
    return null
  }
}

// ── Left: the photos live at Didit ──────────────────────────────────────────

const SLOT = 'flex min-h-[120px] flex-col sm:min-h-[200px] items-center justify-center gap-1.5 rounded-[14px] bg-surface-muted px-4 py-6 text-center inset-ring-1 inset-ring-border'

function PhotosCard({ c }: { c: IdentityCase }) {
  if (c.photosDeleted) {
    return (
      <Panel aria-labelledby="id-photos">
        <div className="grid gap-4 sm:grid-cols-2">
          {[['Foto del DNI borrada', 'Frente del DNI'], ['Selfie borrada', 'Selfie en vivo']].map(([title, label]) => (
            <div key={title}>
              <Label as="p">{label}</Label>
              <div className={`mt-2 ${SLOT}`}>
                <ImageOff aria-hidden="true" className="h-8 w-8 text-ink-secondary" strokeWidth={1.8} />
                <p className="text-[15px] font-medium text-ink">{title}</p>
                <p className="text-[14px] text-ink-secondary">Borrada en Didit</p>
              </div>
            </div>
          ))}
        </div>
        <h3 id="id-photos" className="sr-only">Fotos</h3>
      </Panel>
    )
  }
  if (c.state !== 'open') {
    return (
      <Panel aria-labelledby="id-photos">
        <Label as="h3" id="id-photos">Fotos</Label>
        <p className="mt-2 text-[14.5px] text-ink-secondary">Oqupa no guarda fotos. Didit aún no confirmó el borrado de esta sesión.</p>
      </Panel>
    )
  }
  return (
    <Panel aria-labelledby="id-photos">
      <Label as="h3" id="id-photos">Frente del DNI y selfie en vivo</Label>
      {safeDiditUrl(c.diditUrl) ? (
        <>
          <p className="mt-2 text-[14.5px] leading-5 text-ink-secondary">Ábrelas en Didit, con tu cuenta de Didit, y compara la selfie con la foto del DNI.</p>
          <a
            href={safeDiditUrl(c.diditUrl) ?? undefined} target="_blank" rel="noopener noreferrer"
            className="mt-4 inline-flex h-[46px] items-center gap-2 rounded-full px-[18px] font-sans text-sm font-bold uppercase tracking-[1px] text-secondary inset-ring-2 inset-ring-secondary hover:bg-green-soft"
          >
            <ExternalLink aria-hidden="true" className="h-4 w-4" strokeWidth={2.2} />Abrir las fotos en Didit
            <span className="sr-only">(se abre en otra pestaña)</span>
          </a>
        </>
      ) : (
        <p className="mt-2 flex gap-2 text-[14.5px] leading-5 text-ink-secondary">
          <Info aria-hidden="true" className="mt-0.5 h-[18px] w-[18px] shrink-0" strokeWidth={2.2} />
          <span>Todavía no hay enlace a Didit en este entorno. Busca la sesión en la consola de Didit y vuelve a decidir aquí.</span>
        </p>
      )}
    </Panel>
  )
}

/** The DNI she typed, masked until the reviewer asks to see it (to compare it at Didit). Never stored or logged. */
function Dni({ value }: { value: string | null }) {
  const [shown, setShown] = useState(false)
  if (!value) return <>—</>
  const masked = value.length > 3 ? `${value[0]}${'•'.repeat(value.length - 3)}${value.slice(-2)}` : '•••'
  return (
    <span className="inline-flex items-center gap-3">
      <span>{shown ? value : masked}</span>
      <button type="button" onClick={() => setShown((v) => !v)} className="min-h-11 font-sans text-sm font-medium text-secondary underline-offset-2 hover:underline">
        {shown ? 'Ocultar' : 'Mostrar'}
      </button>
    </span>
  )
}

function TypedCard({ c }: { c: IdentityCase }) {
  const reniec = c.dniMatch === true ? ['El DNI existe y el nombre coincide', 'text-green-d']
    : c.dniMatch === false ? ['El DNI o el nombre no coinciden', 'text-error-strong'] : ['Sin respuesta de RENIEC', 'text-ink-secondary']
  const row = 'grid grid-cols-[minmax(0,140px)_minmax(0,1fr)] items-center gap-3 border-b border-border py-3 text-[15px] last:border-b-0'
  return (
    <Panel aria-labelledby="id-typed">
      <h3 id="id-typed" className="font-serif text-[22px] font-normal text-ink">Datos para comparar</h3>
      <dl className="mt-3">
        {c.typed && (
          <>
            <div className={row}><dt className="text-ink-secondary">Nombre</dt><dd className="min-w-0 text-ink [overflow-wrap:anywhere]">{c.typed.fullName ?? '—'}</dd></div>
            <div className={row}><dt className="text-ink-secondary">DNI</dt><dd className="min-w-0 text-ink"><Dni value={c.typed.dni} /></dd></div>
          </>
        )}
        <div className={row}><dt className="text-ink-secondary">RENIEC</dt><dd className={`min-w-0 font-medium ${reniec[1]}`}>{reniec[0]}</dd></div>
      </dl>
      {!c.typed && <p className="mt-2 text-[13px] leading-[18px] text-ink-secondary">Su nombre y DNI se muestran a quien tiene el caso.</p>}
    </Panel>
  )
}

// ── Right: decide, wait, or read the result ─────────────────────────────────

function DecisionCard({ c, mine, busy, choice, setChoice, onDecide }: {
  c: IdentityCase; mine: boolean; busy: boolean; choice: Decision | null; setChoice: (d: Decision) => void; onDecide: (d: Decision) => void
}) {
  const why = c.ownCase ? 'Este caso es sobre ti.' : !mine ? 'Tómalo para decidir.' : !choice ? 'Elige una opción.' : undefined
  return (
    <Panel aria-labelledby="id-decision" className="self-start">
      <Label as="h3" id="id-decision">¿Es la misma persona?</Label>
      <ChoiceGroup<Decision> label="Decisión" wide className="mt-2" value={(choice ?? '') as Decision} onChange={setChoice} options={CHOICES} />
      <div className="mt-4">
        {choice ? (
          <MessagePreview who="la persona" message={identityMessage(choice, { purpose: c.purpose, subjectLabel: c.subjectLabel })} />
        ) : (
          <div>
            <Label as="p">Lo que recibe la persona</Label>
            <p className="mt-2 rounded-[14px] bg-cream px-4 py-3 font-serif text-[14px] font-light italic text-ink-tertiary inset-ring-1 inset-ring-border">
              Elige una opción para ver el correo.
            </p>
          </div>
        )}
      </div>
      <p className="mt-3 text-[13px] leading-[18px] text-ink-secondary">Al decidir, pedimos a Didit borrar las fotos. El correo sale cuando Didit confirma.</p>
      <Button variant="main" className="mt-4 w-full" isLoading={busy} disabled={!!why} reason={why} onClick={() => { if (choice) onDecide(choice) }}>
        Decidir y borrar fotos
      </Button>
    </Panel>
  )
}

function PendingCard({ c }: { c: IdentityCase }) {
  return (
    <Panel aria-labelledby="id-pending" className="self-start">
      <Label as="h3" id="id-pending">Decisión</Label>
      <p className="mt-2 text-[14.5px] leading-5 text-ink">
        {c.pendingDecision === 'timeout' || !c.pendingDecision ? 'Nadie la revisó a tiempo.' : `Ya hay una decisión: «${decisionWord(c.pendingDecision)}».`}{' '}
        Esperamos que Didit confirme el borrado de las fotos; el aviso sale entonces.
      </p>
    </Panel>
  )
}

function ClosedCard({ c }: { c: IdentityCase }) {
  const sent = decisionOfOutcome(c.outcome)
  const row = 'grid grid-cols-[minmax(0,90px)_minmax(0,1fr)] gap-3 border-b border-border py-3 text-[15px] last:border-b-0'
  return (
    <Panel aria-labelledby="id-closed" className="self-start">
      <Label as="h3" id="id-closed">Decisión</Label>
      <p className="mt-2 flex items-center gap-2 rounded-[14px] bg-green-soft px-4 py-3 text-[16px] font-medium text-green-d">{outcomeWord(c.outcome)}</p>
      <dl className="mt-3">
        {c.photosDeleted && <div className={row}><dt className="text-ink-secondary">Fotos</dt><dd className="font-medium text-green-d">Borradas en Didit</dd></div>}
        <div className={row}><dt className="text-ink-secondary">Se guarda</dt><dd className="text-ink">Resultado, fecha y quién decidió</dd></div>
      </dl>
      {sent && (
        <div className="mt-4">
          <MessagePreview who="la persona" message={identityMessage(sent, { purpose: c.purpose, subjectLabel: c.subjectLabel })} />
        </div>
      )}
    </Panel>
  )
}
