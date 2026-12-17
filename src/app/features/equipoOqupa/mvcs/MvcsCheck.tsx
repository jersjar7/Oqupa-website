import { useCallback, useEffect, useRef, useState } from 'react'
import { AlertTriangle, CircleCheck, ExternalLink, History, UserRound } from 'lucide-react'
import { Avatar, Button, Checkbox, ChoiceGroup, DialogActions, Modal, TextField } from '@/app/components/ui'
import { ToastProvider, useToast } from '@/app/components/ui/Toast'
import { OpsError, opsApi } from '../opsApi'
import { dueLabel } from '../opsWords'
import { takeResult } from '../takeWords'
import { DuePill, EmptyQueue, HeldByOther, Label, NoAccess, Panel, ServerError, SignInAgain, SomeoneWasFirst, ToolsOff } from '../components/QueueStates'
import { MessagePreview } from '../ruc/RucDialogs'
import { whenLabel } from '../ruc/rucWords'
import { mvcsApi, type MvcsCase, type MvcsDecision } from './mvcsApi'
import {
  BUTTON, CHOICES, mvcsMessage, mvcsOutcomeLine, outcomeFor, outcomeWord, parseRegistryNumber, type Choice,
} from './mvcsWords'

/**
 * PUB-31 — the MVCS check of one asesor (concept M9, «Registro de asesores»):
 * the number he typed on «Soy asesor» beside what the reviewer copies from
 * the Ministerio de Vivienda's Registro del Agente Inmobiliario (no API: she
 * searches it by hand), and three decisions — Confirmar, No figura, Figura
 * pero no vigente — each showing the exact email before it goes.
 *
 * Used on its own page (/app/equipo-oqupa/registro-asesores/:caseId, from Hoy)
 * and inside the applications page. No client gate: getMvcsCase checks the
 * Verificar area on the server, answers anyone else with nothing and logs the
 * look. Only the case's holder decides, on the version she saw; a case about
 * herself is refused by the server and said here first.
 */
export default function MvcsCheck(props: { caseId: string; variant?: 'page' | 'inline' }) {
  return (
    <ToastProvider>
      <MvcsCheckView {...props} />
    </ToastProvider>
  )
}

type Load =
  | { status: 'loading' }
  | { status: 'ok'; c: MvcsCase }
  | { status: 'denied' | 'off' | 'signin' | 'error' }

function loadStateOf(err: unknown): Load {
  const code = err instanceof OpsError ? err.code : 'internal'
  if (code === 'permission-denied' || code === 'invalid-argument') return { status: 'denied' }
  if (code === 'failed-precondition') return { status: 'off' }
  if (code === 'unauthenticated') return { status: 'signin' }
  return { status: 'error' }
}

function MvcsCheckView({ caseId, variant = 'page' }: { caseId: string; variant?: 'page' | 'inline' }) {
  const toast = useToast()
  const [load, setLoad] = useState<Load>({ status: 'loading' })
  const [busy, setBusy] = useState(false)
  const [first, setFirst] = useState<string | null>(null)
  const current = useRef(caseId)
  current.current = caseId

  const reload = useCallback(async () => {
    try {
      const c = await mvcsApi.get(caseId)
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

  const take = (c: MvcsCase, takeOver: boolean) => run(async () => {
    const said = takeResult(await opsApi.take(c.caseId, takeOver ? { takeOver: true, version: c.version } : {}))
    setFirst(said.first ?? null)
    if (!said.first) toast.show({ kind: said.kind, message: said.message })
  })

  const release = (c: MvcsCase) => run(async () => {
    const out = await opsApi.release(c.caseId)
    toast.show(out.status === 'released'
      ? { kind: 'done', message: 'Devolviste el caso a la cola.' }
      : { kind: 'error', message: out.status === 'closed' ? 'Este caso ya se cerró.' : 'Ya no tienes este caso.' })
  })

  const decide = async (c: MvcsCase, d: MvcsDecision) => {
    await run(async () => {
      const out = await mvcsApi.decide(c, d)
      toast.show(mvcsOutcomeLine(out, c.applicant.name ?? 'esta persona'))
    })
  }

  const wrap = (node: React.ReactNode) => (variant === 'inline' ? <div>{node}</div> : <Panel>{node}</Panel>)

  if (load.status === 'loading') {
    return <div aria-busy="true" className="h-40 animate-pulse rounded-[10px] bg-surface-muted" />
  }
  if (load.status === 'denied') return wrap(<NoAccess />)
  if (load.status === 'signin') return wrap(<SignInAgain />)
  if (load.status === 'off') return wrap(<ToolsOff />)
  if (load.status !== 'ok') return wrap(<ServerError onRetry={() => void reload()} />)
  return (
    <CaseBody
      key={`${load.c.caseId}:${load.c.version}`}
      c={load.c}
      variant={variant}
      busy={busy}
      first={first}
      onTake={() => void take(load.c, false)}
      onTakeOver={() => void take(load.c, true)}
      onRelease={() => void release(load.c)}
      onDecide={(d) => decide(load.c, d)}
    />
  )
}

function CaseBody({ c, variant, busy, first, onTake, onTakeOver, onRelease, onDecide }: {
  c: MvcsCase; variant: 'page' | 'inline'; busy: boolean; first: string | null
  onTake: () => void; onTakeOver: () => void; onRelease: () => void; onDecide: (d: MvcsDecision) => Promise<void>
}) {
  const now = Date.now()
  const name = c.applicant.name ?? 'Asesor sin nombre'
  const open = c.state === 'open'
  const mine = open && !!c.holder?.mine
  const due = dueLabel(c.dueAt, now)
  const [choice, setChoice] = useState<Choice>('confirm')
  const [copied, setCopied] = useState('')
  const [nameMatches, setNameMatches] = useState(false)

  return (
    <div>
      {variant === 'page' && (
        <header className="flex flex-col gap-3 sm:flex-row sm:items-start">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <Avatar name={name} size={44} />
            <div className="min-w-0">
              <h2 className="font-serif text-[28px] font-normal leading-9 text-ink [overflow-wrap:anywhere]">{name}</h2>
              <p className="text-[14.5px] text-ink-secondary">
                {c.applicant.applicationStatus === 'approved' ? 'Asesor aprobado' : 'Solicitud de asesor'}
                {typeof c.openedAt === 'number' ? ` · llegó ${whenLabel(c.openedAt, now).replace(/^Hoy/, 'hoy').replace(/^Ayer/, 'ayer')}` : ''}
              </p>
            </div>
          </div>
          {open && (
            <span className="self-start">
              <DuePill tone={due.tone}>{due.tone === 'later' ? `Vence ${due.text}` : due.text === 'Vencido' ? 'Vencido' : `Vence ${due.text.toLowerCase()}`}</DuePill>
            </span>
          )}
        </header>
      )}

      <div className={`${variant === 'page' ? 'mt-4' : ''} flex flex-col gap-3`}>
        {first && c.holder?.email === first && <SomeoneWasFirst email={first} />}
        {!open ? (
          <Closed c={c} busy={busy} onReopen={() => void onDecide({ decision: 'reopen' })} />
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
        <div className={`mt-5 grid grid-cols-[minmax(0,1fr)] gap-5 ${variant === 'page' ? 'lg:grid-cols-[minmax(0,1fr)_360px]' : ''}`}>
          <CompareCard
            flat={variant === 'inline'} c={c} name={name} editable={mine && !c.ownCase} choice={choice}
            copied={copied} setCopied={setCopied} nameMatches={nameMatches} setNameMatches={setNameMatches}
          />
          <DecisionCard
            flat={variant === 'inline'} c={c} name={name} mine={mine} busy={busy} choice={choice} setChoice={setChoice}
            copied={copied} nameMatches={nameMatches} onDecide={onDecide}
          />
        </div>
      )}
      {c.history.length > 0 && <Earlier history={c.history} />}
    </div>
  )
}

// ── Left: what he typed beside what the registry says ───────────────────────

/** Inside the applications page's card: a bordered box, not a second shadowed card. */
const FLAT = 'shadow-none! p-4! sm:p-5!'

function CompareCard({ flat, c, name, editable, choice, copied, setCopied, nameMatches, setNameMatches }: {
  flat: boolean; c: MvcsCase; name: string; editable: boolean; choice: Choice
  copied: string; setCopied: (v: string) => void; nameMatches: boolean; setNameMatches: (v: boolean) => void
}) {
  const needsNumber = choice !== 'not_found'
  const parsed = parseRegistryNumber(copied)
  const verdict = needsNumber && parsed ? outcomeFor(choice, c.typedNumber, parsed) : null
  const cell = 'min-w-0 text-[15px] leading-5 text-ink [overflow-wrap:anywhere]'
  return (
    <Panel aria-labelledby="mvcs-compare" className={`self-start ${flat ? FLAT : ''}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h3 id="mvcs-compare" className="font-serif text-[22px] font-normal text-ink">Número de registro</h3>
        <a href={c.registryUrl} target="_blank" rel="noopener noreferrer"
          className="inline-flex min-h-11 items-center gap-1.5 font-sans text-sm font-medium text-secondary underline-offset-2 hover:underline">
          <ExternalLink aria-hidden="true" className="h-4 w-4" strokeWidth={2.2} />Abrir el registro
          <span className="sr-only">(se abre en otra pestaña)</span>
        </a>
      </div>
      <p className="text-[14px] text-ink-secondary">Búscalo por número o por nombre y copia lo que muestra. La página compara los números.</p>

      <div className="mt-4 grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-x-4 border-b border-border pb-2">
        <Label as="p" className="text-[12.5px]!">Lo que escribió</Label>
        <Label as="p" className="text-[12.5px]!">En el registro MVCS</Label>
      </div>

      <div className="border-b border-border py-3">
        <p className="mb-1.5 text-[13px] text-ink-secondary">N.º de registro</p>
        <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-center gap-x-4">
          <span className={`${cell} font-medium [font-variant-numeric:lining-nums_tabular-nums]`} data-testid="typed-number">{c.typedNumber ?? '—'}</span>
          {needsNumber ? (
            <TextField
              label="N.º en el registro MVCS" fieldClassName="[&>label]:sr-only"
              value={copied}
              onChange={(e) => setCopied(e.target.value.slice(0, 40))}
              readOnly={!editable}
              autoComplete="off" spellCheck={false} autoCapitalize="characters"
              placeholder={editable ? 'Cópialo del registro' : undefined}
            />
          ) : (
            <span className="text-[14.5px] text-ink-secondary">No figura</span>
          )}
        </div>
      </div>

      <div className="py-3">
        <p className="mb-1.5 text-[13px] text-ink-secondary">Nombre</p>
        <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-start gap-x-4">
          <span className={cell}>{name}</span>
          {choice === 'confirm' ? (
            editable
              ? <Checkbox label="El registro lo muestra a su nombre" checked={nameMatches} onChange={setNameMatches} />
              : <span className="text-[14.5px] text-ink-secondary">—</span>
          ) : (
            <span className="text-[14.5px] text-ink-secondary">—</span>
          )}
        </div>
      </div>

      <div className="border-t border-border py-3">
        <p className="mb-1.5 text-[13px] text-ink-secondary">Estado</p>
        <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-start gap-x-4">
          <span className="text-[15px] text-ink-secondary">—</span>
          <span className="text-[15px] text-ink" data-testid="registry-state">{choice === 'confirm' ? 'Vigente' : choice === 'not_current' ? 'No vigente' : 'No figura'}</span>
        </div>
        <p className="mt-1 text-[13px] text-ink-secondary">Lo marcas con la decisión.</p>
      </div>

      {needsNumber && copied.trim() !== '' && !parsed ? (
        <p className="mt-1 flex gap-2.5 rounded-[14px] bg-red-soft px-4 py-3 text-[14px] leading-5 text-ink">
          <AlertTriangle aria-hidden="true" className="mt-0.5 h-[18px] w-[18px] shrink-0 text-error-strong" strokeWidth={2.2} />
          <span>Copia el número tal como figura: de 3 a 12 letras o números.</span>
        </p>
      ) : verdict?.mismatch ? (
        <p className="mt-1 flex gap-2.5 rounded-[14px] bg-yellow-soft px-4 py-3 text-[14px] leading-5 text-ink">
          <AlertTriangle aria-hidden="true" className="mt-0.5 h-[18px] w-[18px] shrink-0" strokeWidth={2.2} />
          <span><strong className="font-medium">Los números no coinciden.</strong> Si decides así, le pedimos corregir el número («No encontramos tu registro»).</span>
        </p>
      ) : verdict && choice === 'not_current' ? (
        <p className="mt-1 flex items-center gap-2.5 rounded-[14px] bg-surface-muted px-4 py-3 text-[14px] leading-5 text-ink">
          <CircleCheck aria-hidden="true" className="h-[18px] w-[18px] shrink-0 text-ink-secondary" strokeWidth={2.4} />
          <span className="font-medium">El número coincide · no vigente</span>
        </p>
      ) : verdict ? (
        <p className="mt-1 flex items-center gap-2.5 rounded-[14px] bg-green-soft px-4 py-3 text-[14px] leading-5 text-ink">
          <CircleCheck aria-hidden="true" className="h-[18px] w-[18px] shrink-0 text-green-d" strokeWidth={2.4} />
          <span className="font-medium">{choice === 'confirm' && nameMatches ? 'Número y nombre coinciden' : 'El número coincide'}</span>
        </p>
      ) : null}
    </Panel>
  )
}

// ── Right: the decision and the email it sends ──────────────────────────────

function DecisionCard({ flat, c, name, mine, busy, choice, setChoice, copied, nameMatches, onDecide }: {
  flat: boolean; c: MvcsCase; name: string; mine: boolean; busy: boolean; choice: Choice; setChoice: (v: Choice) => void
  copied: string; nameMatches: boolean; onDecide: (d: MvcsDecision) => Promise<void>
}) {
  const parsed = parseRegistryNumber(copied)
  const verdict = outcomeFor(choice, c.typedNumber, parsed)
  const first = name.split(/\s+/)[0] || name
  const why = !mine ? 'Tómalo para decidir.'
    : c.ownCase ? 'Este caso es sobre ti: lo decide otra persona del área.'
      : !c.typedNumber ? 'No escribió un número que comparar.'
        : choice !== 'not_found' && !parsed ? 'Copia el número tal como figura en el registro.'
          : choice === 'confirm' && !nameMatches ? 'Marca que el registro lo muestra a su nombre.'
            : undefined

  const send = () => {
    if (choice === 'not_found') return void onDecide({ decision: 'not_found' })
    if (!parsed) return
    if (choice === 'confirm') return void onDecide({ decision: 'confirm', registryNumber: parsed, nameMatches: true })
    return void onDecide({ decision: 'not_current', registryNumber: parsed })
  }

  return (
    <Panel aria-labelledby="mvcs-decision" className={`self-start ${flat ? FLAT : ''}`}>
      <Label as="h3" id="mvcs-decision">Decisión</Label>
      <ChoiceGroup<Choice> label="Decisión" wide className="mt-2" value={choice} onChange={setChoice} options={CHOICES} />
      {verdict?.mismatch && (
        <p role="status" className="mt-4 flex gap-2.5 rounded-[14px] bg-yellow-soft px-4 py-3 text-[14px] leading-5 text-ink">
          <AlertTriangle aria-hidden="true" className="mt-0.5 h-[18px] w-[18px] shrink-0" strokeWidth={2.2} />
          <span><strong className="font-medium">Los números no coinciden,</strong> así que se envía «No encontramos tu registro», no {choice === 'confirm' ? 'la confirmación' : '«no vigente»'}.</span>
        </p>
      )}
      <div className="mt-4">
        {verdict && c.typedNumber ? (
          <MessagePreview
            who={first}
            message={mvcsMessage(verdict.outcome, {
              typed: c.typedNumber, published: parsed ?? c.typedNumber, approved: c.applicant.applicationStatus === 'approved',
            })}
          />
        ) : (
          <div>
            <Label as="p">Lo que recibe {first}</Label>
            <p className="mt-2 rounded-[14px] bg-cream px-4 py-3 font-serif text-[14px] font-light italic text-ink-tertiary inset-ring-1 inset-ring-border">
              Copia el número del registro para ver el correo.
            </p>
          </div>
        )}
      </div>
      <p className="mt-3 text-[13px] leading-[18px] text-ink-secondary">Mientras no se confirme, su perfil no muestra ningún número.</p>
      <Button variant="main" className="mt-4 w-full" isLoading={busy} disabled={!!why} reason={why} onClick={send}>
        {BUTTON[verdict?.outcome ?? (choice === 'confirm' ? 'confirmado' : choice === 'not_found' ? 'no_figura' : 'no_vigente')]}
      </Button>
    </Panel>
  )
}

// ── A decided case, and the earlier decisions ───────────────────────────────

function Closed({ c, busy, onReopen }: { c: MvcsCase; busy: boolean; onReopen: () => void }) {
  const name = c.applicant.name ?? 'Esta persona'
  const [asking, setAsking] = useState(false)
  if (c.outcome === 'void' || !c.outcome) {
    return <Panel><EmptyQueue line="Este caso ya no está abierto: se cerró sin decisión." /></Panel>
  }
  const line = c.outcome === 'confirmado'
    ? `${c.applicant.applicationStatus === 'approved' ? 'Su perfil muestra' : 'Su perfil mostrará'} el número del registro.`
    : c.outcome === 'no-figura'
      ? `Le pedimos a ${name} corregir el número. Cuando lo corrija, el caso vuelve a la cola.`
      : `Le avisamos que no está vigente. Cuando lo renueve y lo escriba, el caso vuelve a la cola.`
  return (
    <div className={`flex flex-col gap-3 rounded-[14px] px-4 py-3 sm:flex-row sm:items-center ${c.outcome === 'confirmado' ? 'bg-green-soft' : 'bg-surface-muted'}`}>
      <span className="min-w-0 flex-1 text-[14.5px] text-ink"><strong className="font-medium">{outcomeWord(c.outcome)}.</strong> {line} El caso se cerró.</span>
      <Button variant="outline" size="sm" className="self-start sm:self-auto" isLoading={busy} onClick={() => setAsking(true)}>Reabrir</Button>
      <Modal isOpen={asking} onClose={() => setAsking(false)} title="Reabrir el caso">
        <p className="text-[15px] leading-[21px] text-ink">
          {c.outcome === 'confirmado'
            ? `El perfil de ${name} deja de mostrar el número ahora, hasta que decidas de nuevo. No le enviamos correo.`
            : `El caso vuelve a estar abierto y lo tienes tú. No le enviamos correo a ${name}.`}
        </p>
        <DialogActions>
          <Button variant="text" onClick={() => setAsking(false)}>Cancelar</Button>
          <Button variant="main" isLoading={busy} onClick={() => { setAsking(false); onReopen() }}>Reabrir</Button>
        </DialogActions>
      </Modal>
    </div>
  )
}

function Earlier({ history }: { history: MvcsCase['history'] }) {
  return (
    <div className="mt-5">
      <Label as="p" className="flex items-center gap-1.5"><History aria-hidden="true" className="h-4 w-4" strokeWidth={2.2} />Antes</Label>
      <ul className="mt-2 flex flex-col gap-1 text-[14px] text-ink-secondary">
        {history.slice(0, 5).map((h, i) => (
          <li key={i}>
            {h.mismatch ? 'No figura: el registro mostraba otro número' : outcomeWord(h.outcome)}{typeof h.at === 'number' ? ` · ${whenLabel(h.at, Date.now())}` : ''}
          </li>
        ))}
      </ul>
    </div>
  )
}
