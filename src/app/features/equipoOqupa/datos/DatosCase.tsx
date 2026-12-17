import { useCallback, useEffect, useRef, useState } from 'react'
import { AlertTriangle, CircleCheck, Download, History, UserRound } from 'lucide-react'
import { Avatar, Button, Checkbox, ChoiceGroup, DialogActions, Modal } from '@/app/components/ui'
import { ToastProvider, useToast } from '@/app/components/ui/Toast'
import { OpsError, opsApi } from '../opsApi'
import { dueLabel } from '../opsWords'
import { takeResult } from '../takeWords'
import { DuePill, EmptyQueue, HeldByOther, Label, NoAccess, Panel, ServerError, SignInAgain, SomeoneWasFirst, ToolsOff } from '../components/QueueStates'
import { dayLabel, whenLabel } from '../ruc/rucWords'
import { datosApi, type DataCase } from './datosApi'
import {
  BUTTON_SEND, decisionChoices, outcomeLine, outcomeWord, REASON_WORDS, receivesLine, TYPE_WORDS,
  type DataDecision, type DataReason,
} from './datosWords'

/**
 * PUB-36 — one personal-data request (Privacidad): what she asked, the legal
 * time, and the decision for its kind, each saying what she will be told
 * before anything is sent. The copy of an access request is built by the
 * server when the case is answered, so «Enviar y cerrar» is that one press.
 * No client gate: getDataRequestCase checks the area on the server, sends
 * nothing to anyone else and logs the look. Only the holder decides, on the
 * version she saw; a case about herself is refused by the server and said
 * here first. Never shown: her email or phone (the server does not send them).
 */
export default function DatosCase({ caseId }: { caseId: string }) {
  return (
    <ToastProvider>
      <DatosCaseView caseId={caseId} />
    </ToastProvider>
  )
}

type Load =
  | { status: 'loading' }
  | { status: 'ok'; c: DataCase }
  | { status: 'denied' | 'off' | 'signin' | 'error' }

function loadStateOf(err: unknown): Load {
  const code = err instanceof OpsError ? err.code : 'internal'
  if (code === 'permission-denied' || code === 'invalid-argument') return { status: 'denied' }
  if (code === 'failed-precondition') return { status: 'off' }
  if (code === 'unauthenticated') return { status: 'signin' }
  return { status: 'error' }
}

function DatosCaseView({ caseId }: { caseId: string }) {
  const toast = useToast()
  const [load, setLoad] = useState<Load>({ status: 'loading' })
  const [busy, setBusy] = useState(false)
  const [first, setFirst] = useState<string | null>(null)
  const current = useRef(caseId)
  current.current = caseId

  const reload = useCallback(async () => {
    try {
      const c = await datosApi.get(caseId)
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

  const take = (c: DataCase, takeOver: boolean) => run(async () => {
    const said = takeResult(await opsApi.take(c.caseId, takeOver ? { takeOver: true, version: c.version } : {}))
    setFirst(said.first ?? null)
    if (!said.first) toast.show({ kind: said.kind, message: said.message })
  })

  const release = (c: DataCase) => run(async () => {
    const out = await opsApi.release(c.caseId)
    toast.show(out.status === 'released'
      ? { kind: 'done', message: 'Devolviste el caso a la cola.' }
      : { kind: 'error', message: out.status === 'closed' ? 'Este caso ya se cerró.' : 'Ya no tienes este caso.' })
  })

  const decide = (c: DataCase, decision: DataDecision, reason?: DataReason) => run(async () => {
    const out = await datosApi.decide(c.caseId, c.version, decision, reason)
    const said = outcomeLine(out, c.account.name?.split(/\s+/)[0] ?? 'la persona')
    toast.show({ kind: said.kind, message: said.message })
  })

  if (load.status === 'loading') return <div aria-busy="true" className="h-40 animate-pulse rounded-[10px] bg-surface-muted" />
  if (load.status === 'denied') return <Panel><NoAccess /></Panel>
  if (load.status === 'signin') return <Panel><SignInAgain /></Panel>
  if (load.status === 'off') return <Panel><ToolsOff /></Panel>
  if (load.status !== 'ok' || !TYPE_WORDS[load.c.type]) return <Panel><ServerError onRetry={() => void reload()} /></Panel>
  return (
    <CaseBody
      key={`${load.c.caseId}:${load.c.version}`}
      c={load.c}
      busy={busy}
      first={first}
      onTake={() => void take(load.c, false)}
      onTakeOver={() => void take(load.c, true)}
      onRelease={() => void release(load.c)}
      onDecide={(d, r) => decide(load.c, d, r)}
    />
  )
}

function CaseBody({ c, busy, first, onTake, onTakeOver, onRelease, onDecide }: {
  c: DataCase; busy: boolean; first: string | null
  onTake: () => void; onTakeOver: () => void; onRelease: () => void
  onDecide: (d: DataDecision, r?: DataReason) => Promise<void>
}) {
  const now = Date.now()
  const name = c.account.name ?? 'Persona sin nombre'
  const words = TYPE_WORDS[c.type]
  const open = c.state === 'open'
  const mine = open && !!c.holder?.mine
  const due = dueLabel(c.dueAt, now)
  return (
    <div>
      <header className="flex flex-col gap-3 sm:flex-row sm:items-start">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <Avatar name={name} size={44} />
          <div className="min-w-0">
            <h2 className="font-serif text-[28px] font-normal leading-9 text-ink [overflow-wrap:anywhere]">{name}</h2>
            <p className="text-[14.5px] text-ink-secondary">
              {words.title}
              {typeof c.receivedAt === 'number' ? ` · llegó ${whenLabel(c.receivedAt, now).replace(/^Hoy/, 'hoy').replace(/^Ayer/, 'ayer')}` : ''}
            </p>
          </div>
        </div>
        {open && (
          <span className="self-start">
            <DuePill tone={due.tone}>{due.tone === 'later' ? `Vence ${due.text}` : due.text === 'Vencido' ? 'Vencido' : `Vence ${due.text.toLowerCase()}`}</DuePill>
          </span>
        )}
      </header>

      <div className="mt-4 flex flex-col gap-3">
        {first && c.holder?.email === first && <SomeoneWasFirst email={first} />}
        {!open ? (
          <Closed c={c} />
        ) : c.ownCase ? (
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

      {open && (
        <div className="mt-5 grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1fr)_380px]">
          <AskCard c={c} now={now} />
          <DecisionCard c={c} name={name} mine={mine} busy={busy} onDecide={onDecide} />
        </div>
      )}
      {c.history.length > 0 && <Earlier history={c.history} />}
    </div>
  )
}

// ── Left: what she asked and the time the law gives ─────────────────────────

function AskCard({ c, now }: { c: DataCase; now: number }) {
  const words = TYPE_WORDS[c.type]
  const due = dueLabel(c.dueAt, now)
  const row = 'flex items-baseline justify-between gap-4 border-b border-border py-3 last:border-b-0'
  return (
    <Panel aria-labelledby="datos-ask" className="self-start">
      <h3 id="datos-ask" className="font-serif text-[22px] font-normal text-ink">Lo que pide</h3>
      <dl className="mt-2">
        <div className={row}><dt className="text-[14px] text-ink-secondary">Solicitud</dt><dd className="text-right text-[15px] text-ink">{words.title}</dd></div>
        <div className={row}><dt className="text-[14px] text-ink-secondary">Plazo de ley</dt><dd className="text-right text-[15px] text-ink">{words.days} días hábiles</dd></div>
        <div className={row}><dt className="text-[14px] text-ink-secondary">Responder antes de</dt><dd className="text-right text-[15px] whitespace-nowrap text-ink">{due.text === 'Vencido' ? 'Vencido' : due.text}</dd></div>
        <div className={row}>
          <dt className="text-[14px] text-ink-secondary">Su cuenta</dt>
          <dd className="text-right text-[15px] text-ink">{c.account.exists === false ? 'Ya no existe' : c.account.exists === null ? 'No pudimos revisarla' : 'Existe'}</dd>
        </div>
      </dl>
      {c.type === 'correction' && (
        <div className="mt-3">
          <Label as="p">Lo que escribió</Label>
          <p className="mt-2 whitespace-pre-wrap rounded-[14px] bg-cream px-4 py-3 text-[14.5px] leading-[21px] text-ink inset-ring-1 inset-ring-border [overflow-wrap:anywhere]">
            {c.request.correction ?? 'No escribió el detalle.'}
          </p>
          <p className="mt-2 text-[13px] leading-[18px] text-ink-secondary">Haz el cambio con las herramientas de siempre y luego confirma abajo.</p>
        </div>
      )}
      {c.type === 'access' && (
        <p className="mt-3 text-[13px] leading-[18px] text-ink-secondary">
          La copia solo lleva sus propios datos, nunca los de otras personas. Se prepara al enviar.
        </p>
      )}
      {c.type === 'deletion' && (
        <p className="mt-3 text-[13px] leading-[18px] text-ink-secondary">
          Si administra una inmobiliaria, primero debe pasarla a otra persona o cerrarla.
        </p>
      )}
      {c.account.exists === false && (
        <p role="status" className="mt-3 flex gap-2.5 rounded-[14px] bg-yellow-soft px-4 py-3 text-[14px] leading-5 text-ink">
          <AlertTriangle aria-hidden="true" className="mt-0.5 h-[18px] w-[18px] shrink-0" strokeWidth={2.2} />
          <span>Esa cuenta ya no existe. Al cerrar, no se envía correo.</span>
        </p>
      )}
    </Panel>
  )
}

// ── Right: the decision and what she is told ────────────────────────────────

function DecisionCard({ c, name, mine, busy, onDecide }: {
  c: DataCase; name: string; mine: boolean; busy: boolean; onDecide: (d: DataDecision, r?: DataReason) => Promise<void>
}) {
  const options = decisionChoices(c.type).filter((o) => c.decisions.includes(o.value))
  const [decision, setDecision] = useState<DataDecision>(options[0]?.value ?? 'answered')
  const [reason, setReason] = useState<DataReason | null>(null)
  const [corrected, setCorrected] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const first = name.split(/\s+/)[0] || name
  const declined = decision === 'declined'
  const reasons = c.reasons.filter((r) => r in REASON_WORDS)
  const only = reasons.length === 1 ? (reasons[0] ?? null) : null
  const chosenReason: DataReason | null = declined ? (reason ?? only) : null
  const gone = c.account.exists === false

  const why = !mine ? 'Tómalo para decidir.'
    : c.ownCase ? 'Este caso es sobre ti: lo decide otra persona del área.'
      : options.length === 0 ? 'Este pedido no tiene una decisión disponible.'
        : declined && !chosenReason ? 'Elige el motivo.'
        : decision === 'corrected' && !gone && !corrected ? 'Confirma que ya hiciste el cambio.'
          : undefined

  const send = () => {
    if (decision === 'deleted') return setConfirming(true)
    return void onDecide(decision, chosenReason ?? undefined)
  }

  return (
    <Panel aria-labelledby="datos-decision" className="self-start">
      <Label as="h3" id="datos-decision">Decisión</Label>
      {options.length > 1 && (
        <ChoiceGroup<DataDecision> label="Decisión" wide className="mt-2" value={decision} onChange={(v) => { setDecision(v); setReason(null) }} options={options} />
      )}
      {declined && reasons.length > 1 && (
        <ChoiceGroup<DataReason>
          label="Motivo" wide className="mt-3" value={chosenReason ?? ('' as DataReason)} onChange={setReason}
          options={reasons.map((r) => ({ value: r, ...REASON_WORDS[r] }))}
        />
      )}
      {declined && only && (
        <p className="mt-3 text-[14px] text-ink-secondary">{REASON_WORDS[only].description}</p>
      )}
      {decision === 'corrected' && !gone && (
        <div className="mt-3"><Checkbox label="Confirmo que hice el cambio" checked={corrected} onChange={setCorrected} /></div>
      )}
      <div className="mt-4">
        <Label as="p">Lo que recibe {first}</Label>
        <p className="mt-2 rounded-[14px] bg-cream px-4 py-3 text-[14.5px] leading-[21px] text-ink inset-ring-1 inset-ring-border">
          {gone ? 'Nada: su cuenta ya no existe.' : receivesLine(c.type, decision, chosenReason)}
        </p>
      </div>
      <Button variant="main" className="mt-4 w-full" isLoading={busy} disabled={!!why} reason={why} onClick={send}>
        {gone && decision !== 'deleted' ? 'Cerrar el caso' : BUTTON_SEND[decision]}
      </Button>
      <Modal isOpen={confirming} onClose={() => setConfirming(false)} title="Eliminar la cuenta">
        <p className="text-[15px] leading-[21px] text-ink">
          Se elimina la cuenta de {name} y sus datos, igual que cuando ella lo hace. No se puede deshacer. Le avisamos por correo.
        </p>
        <DialogActions>
          <Button variant="text" onClick={() => setConfirming(false)}>Cancelar</Button>
          <Button variant="main" isLoading={busy} onClick={() => { setConfirming(false); void onDecide('deleted') }}>Eliminar la cuenta</Button>
        </DialogActions>
      </Modal>
    </Panel>
  )
}

// ── A decided case, and the earlier requests ────────────────────────────────

function Closed({ c }: { c: DataCase }) {
  if (c.outcome === 'void' || !c.outcome) {
    return <Panel><EmptyQueue line="Este caso ya no está abierto: se cerró sin respuesta." /></Panel>
  }
  const now = Date.now()
  const live = c.type === 'access' && c.outcome === 'answered' && c.export && typeof c.export.expiresAt === 'number' && c.export.expiresAt > now
  return (
    <div className="flex flex-col gap-2 rounded-[14px] bg-green-soft px-4 py-3 text-[14.5px] leading-5 text-ink">
      <span className="flex gap-2.5">
        <CircleCheck aria-hidden="true" className="mt-0.5 h-[18px] w-[18px] shrink-0 text-green-d" strokeWidth={2.4} />
        <span><strong className="font-medium">{outcomeWord(c.outcome)}.</strong> El caso se cerró.</span>
      </span>
      {live && (
        <span className="flex gap-2.5 pl-0.5">
          <Download aria-hidden="true" className="mt-0.5 h-[18px] w-[18px] shrink-0 text-green-d" strokeWidth={2.2} />
          <span>La copia espera hasta el {dayLabel(c.export!.expiresAt)}. Ella la baja desde su cuenta; nunca va por correo.</span>
        </span>
      )}
    </div>
  )
}

function Earlier({ history }: { history: DataCase['history'] }) {
  return (
    <div className="mt-5">
      <Label as="p" className="flex items-center gap-1.5"><History aria-hidden="true" className="h-4 w-4" strokeWidth={2.2} />Antes</Label>
      <ul className="mt-2 flex flex-col gap-1 text-[14px] text-ink-secondary">
        {history.slice(0, 5).map((h, i) => (
          <li key={i}>
            {outcomeWord(h.outcome)}{typeof h.receivedAt === 'number' ? ` · pidió ${whenLabel(h.receivedAt, Date.now())}` : ''}
          </li>
        ))}
      </ul>
    </div>
  )
}
