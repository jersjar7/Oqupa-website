import { useCallback, useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { AlertTriangle, BadgeCheck, CircleCheck, CircleHelp, Clock, ExternalLink, FileText, Lock } from 'lucide-react'
import { Avatar, BackLink, Button, Checkbox, ChoiceGroup, Modal, SegmentedControl, TextField } from '@/app/components/ui'
import { ToastProvider, useToast } from '@/app/components/ui/Toast'
import { useSetPageMeta } from '@/app/components/shell/pageMetaContext'
import { OpsError, opsApi } from '../opsApi'
import { dueLabel } from '../opsWords'
import { takeResult } from '../takeWords'
import { DuePill, HeldByOther, Label, NoAccess, Panel, ServerError, SignInAgain, SomeoneWasFirst, ToolsOff, EmptyQueue } from '../components/QueueStates'
import { AuditNote } from '../components/TeamHomeBits'
import { rucApi, type Decision, type RucCase } from '../ruc/rucApi'
import { AskDialog, MessagePreview, RejectDialog } from '../ruc/RucDialogs'
import {
  approvedMessage, CONSULTA_RUC_URL, dayLabel, LIMITS, outcomeLine, providersLabel, rucQueueHref, sizeLabel, sunatWord,
  typeLabel, whenLabel, within, type RejectReason,
} from '../ruc/rucWords'

/**
 * PUB-29 — one RUC to decide (concept M3–M5, w-ops-ruc-detail/-ask/-reject),
 * at /app/equipo-oqupa/verificar-ruc/:caseId.
 *
 * No client gate, as PUB-28's case page: the page always asks getRucCase,
 * which checks the Verificar area on the server, answers anyone else with
 * nothing and logs both the look and a refusal (spec 18 §3). Left: what
 * SUNAT's padrón said and the representatives as the reviewer types them from
 * Consulta RUC. Middle: who asks — the identity RESULT only (never a photo, a
 * number or an address). Right: the decision and the exact message it sends.
 * Only the case's holder can decide, on the version she saw.
 */
export default function RucCasePage() {
  return (
    <ToastProvider>
      <RucCaseView />
    </ToastProvider>
  )
}

type Load =
  | { status: 'loading' }
  | { status: 'ok'; c: RucCase }
  | { status: 'denied' | 'off' | 'signin' | 'error' }

function loadStateOf(err: unknown): Load {
  const code = err instanceof OpsError ? err.code : 'internal'
  if (code === 'permission-denied' || code === 'invalid-argument') return { status: 'denied' }
  if (code === 'failed-precondition') return { status: 'off' }
  if (code === 'unauthenticated') return { status: 'signin' }
  return { status: 'error' }
}

type Choice = 'approve' | 'ask' | 'reject'

function RucCaseView() {
  const { caseId = '' } = useParams()
  useSetPageMeta({ title: 'Verificar RUC' })
  const toast = useToast()
  const [load, setLoad] = useState<Load>({ status: 'loading' })
  const [busy, setBusy] = useState(false)
  const [first, setFirst] = useState<string | null>(null)
  const current = useRef(caseId)
  current.current = caseId

  const reload = useCallback(async () => {
    try {
      const c = await rucApi.get(caseId)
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

  const take = (c: RucCase, takeOver: boolean) => run(async () => {
    const said = takeResult(await opsApi.take(c.caseId, takeOver ? { takeOver: true, version: c.version } : {}))
    setFirst(said.first ?? null)
    if (!said.first) toast.show({ kind: said.kind, message: said.message })
  })

  const release = (c: RucCase) => run(async () => {
    const out = await opsApi.release(c.caseId)
    toast.show(out.status === 'released'
      ? { kind: 'done', message: 'Devolviste el caso a la cola.' }
      : { kind: 'error', message: out.status === 'closed' ? 'Este caso ya se cerró.' : 'Ya no tienes este caso.' })
  })

  /** Resolves true when the decision went through (so a dialog can close). */
  const decide = async (c: RucCase, d: Decision): Promise<boolean> => {
    let ok = false
    await run(async () => {
      const out = await rucApi.decide(c.caseId, c.version, d)
      const said = outcomeLine(out, c.inmobiliaria.name ?? 'La inmobiliaria')
      toast.show(said)
      ok = said.kind === 'done'
    })
    return ok
  }

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <BackLink to={rucQueueHref}>Verificar RUC</BackLink>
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
            c={load.c}
            busy={busy}
            first={first}
            onTake={() => void take(load.c, false)}
            onTakeOver={() => void take(load.c, true)}
            onRelease={() => void release(load.c)}
            onDecide={(d) => decide(load.c, d)}
          />
        ) : null}
      </div>
      <AuditNote />
    </div>
  )
}

function CaseBody({ c, busy, first, onTake, onTakeOver, onRelease, onDecide }: {
  c: RucCase; busy: boolean; first: string | null
  onTake: () => void; onTakeOver: () => void; onRelease: () => void; onDecide: (d: Decision) => Promise<boolean>
}) {
  const now = Date.now()
  const name = c.inmobiliaria.name ?? 'Inmobiliaria sin nombre'
  const who = c.titular?.name ?? 'quien lo pide'
  const open = c.state === 'open'
  const mine = open && !!c.holder?.mine
  const waiting = c.request?.state === 'open'
  const due = dueLabel(c.dueAt, now)

  // The representative, typed from Consulta RUC; kept here so it survives a reload.
  const [rep, setRep] = useState({ name: '', role: '' })
  const [fullList, setFullList] = useState(false)
  const [isRequester, setIsRequester] = useState(false)
  const [byHand, setByHand] = useState(false)

  return (
    <>
      <header className="flex flex-col gap-3 sm:flex-row sm:items-start">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <Avatar name={name} size={44} square />
          <div className="min-w-0">
            <h2 className="font-serif text-[28px] font-normal leading-9 text-ink [overflow-wrap:anywhere]">{name}</h2>
            <p className="text-[14.5px] text-ink-secondary">
              {c.titular?.name ? `${c.titular.name} pide administrar la página` : 'Pide administrar la página'}
              {typeof c.openedAt === 'number' ? ` · llegó ${whenLabel(c.openedAt, now).replace(/^Hoy/, 'hoy').replace(/^Ayer/, 'ayer')}` : ''}
            </p>
          </div>
        </div>
        {open && (waiting
          ? <span className="inline-flex h-7 items-center gap-1.5 self-start rounded-full bg-surface-muted px-2.5 font-sans text-[13px] font-medium uppercase tracking-[0.3px] text-ink"><Clock aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={2.4} />Esperando un documento</span>
          : <span className="self-start"><DuePill tone={due.tone}>{due.tone === 'later' ? `Vence ${due.text}` : due.text === 'Vencido' ? 'Vencido' : `Vence ${due.text.toLowerCase()}`}</DuePill></span>)}
      </header>

      <div className="mt-4 flex flex-col gap-3">
        {first && c.holder?.email === first && <SomeoneWasFirst email={first} />}
        {!open ? (
          <Closed c={c} busy={busy} onReopen={() => void onDecide({ decision: 'reopen' })} />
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
        {open && waiting && c.request && (
          <div role="status" className="flex gap-2.5 rounded-[14px] bg-yellow-soft px-4 py-3 text-[14.5px] leading-5 text-ink">
            <Clock aria-hidden="true" className="mt-0.5 h-[18px] w-[18px] shrink-0" strokeWidth={2.2} />
            <span>
              <strong className="font-medium">Pedimos {c.request.doc === 'vigencia_poder' ? 'la vigencia de poder' : `«${c.request.docLabel ?? 'el documento'}»`} {whenLabel(c.request.askedAt, now).replace(/^Hoy/, 'hoy').replace(/^Ayer/, 'ayer')}.</strong>{' '}
              El enlace vence el {dayLabel(c.request.expiresAt)}. El plazo de 1 día se detiene hasta que llegue; puedes decidir antes si ya tienes cómo.
            </span>
          </div>
        )}
      </div>

      {!open ? (
        <div className="mt-5 grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-2">
          <SunatCard c={c} />
          <RequesterCard c={c} />
        </div>
      ) : (
      <div className="mt-5 grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_340px]">
        <div className="flex flex-col gap-5">
          <SunatCard c={c} />
          <RepresentativesCard
            c={c} editable={mine} rep={rep} setRep={setRep}
            fullList={fullList} setFullList={setFullList} isRequester={isRequester} setIsRequester={setIsRequester}
            byHand={byHand} setByHand={setByHand}
          />
        </div>
        <div className="flex flex-col gap-5">
          <RequesterCard c={c} />
          {c.document && <DocumentCard c={c} />}
        </div>
        <DecisionCard
          c={c} name={name} who={who} mine={mine} busy={busy} onDecide={onDecide}
          rep={rep} fullList={fullList} isRequester={isRequester} byHand={byHand}
        />
      </div>
      )}
    </>
  )
}

// ── Left: SUNAT ─────────────────────────────────────────────────────────────

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[110px_minmax(0,1fr)] gap-3 py-2.5 text-[14.5px] leading-5">
      <dt className="text-ink-secondary">{label}</dt>
      <dd className="text-ink [overflow-wrap:anywhere]">{children}</dd>
    </div>
  )
}

function SunatValue({ value, good }: { value: string | null; good: boolean }) {
  return good
    ? <span className="inline-flex items-center gap-1.5 font-medium text-green-d"><CircleCheck aria-hidden="true" className="h-4 w-4" strokeWidth={2.4} />{sunatWord(value)}</span>
    : <span className="inline-flex items-center gap-1.5 font-medium text-error-strong"><AlertTriangle aria-hidden="true" className="h-4 w-4" strokeWidth={2.4} />{sunatWord(value)}</span>
}

function padronDate(iso: string | null | undefined): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return ''
  return dayLabel(Date.parse(`${iso}T12:00:00-05:00`))
}

function SunatCard({ c }: { c: RucCase }) {
  const p = c.legal.padron
  const found = !c.legal.unchecked && p
  const okEstado = !!found && p.estado === 'ACTIVO'
  const okCond = !!found && p.condicion === 'HABIDO'
  return (
    <Panel aria-labelledby="ruc-sunat">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <h3 id="ruc-sunat" className="font-serif text-[22px] font-normal text-ink">En SUNAT</h3>
        {found && p.date && <span className="font-serif text-xs font-light italic text-ink-tertiary">Padrón del {padronDate(p.date)}</span>}
      </div>
      <dl className="mt-2 divide-y divide-border">
        <Row label="RUC"><span className="[font-variant-numeric:lining-nums_tabular-nums]">{c.legal.ruc ?? '—'}</span></Row>
        <Row label="Razón social">{c.legal.legalName ?? '—'}</Row>
        {found ? (
          <>
            <Row label="Estado"><SunatValue value={p.estado} good={okEstado} /></Row>
            <Row label="Condición"><SunatValue value={p.condicion} good={okCond} /></Row>
          </>
        ) : null}
      </dl>
      {!found ? (
        <p className="mt-3 flex gap-2.5 rounded-[14px] bg-yellow-soft px-4 py-3 text-[14px] leading-5 text-ink">
          <CircleHelp aria-hidden="true" className="mt-0.5 h-[18px] w-[18px] shrink-0" strokeWidth={2.2} />
          <span><strong className="font-medium">El padrón no respondió.</strong> Lee el estado y la condición en Consulta RUC antes de decidir.</span>
        </p>
      ) : !(okEstado && okCond) ? (
        <p className="mt-3 flex gap-2.5 rounded-[14px] bg-red-soft px-4 py-3 text-[14px] leading-5 text-ink">
          <AlertTriangle aria-hidden="true" className="mt-0.5 h-[18px] w-[18px] shrink-0 text-error-strong" strokeWidth={2.2} />
          <span><strong className="font-medium text-error-strong">Solo verificamos un RUC activo y habido.</strong> Recházalo con ese motivo.</span>
        </p>
      ) : null}
    </Panel>
  )
}

function RepresentativesCard({ c, editable, rep, setRep, fullList, setFullList, isRequester, setIsRequester, byHand, setByHand }: {
  c: RucCase; editable: boolean
  rep: { name: string; role: string }; setRep: (r: { name: string; role: string }) => void
  fullList: boolean; setFullList: (v: boolean) => void
  isRequester: boolean; setIsRequester: (v: boolean) => void
  byHand: boolean; setByHand: (v: boolean) => void
}) {
  const locked = editable ? undefined : 'Tómalo para escribir.'
  return (
    <Panel aria-labelledby="ruc-reps">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h3 id="ruc-reps" className="font-serif text-[22px] font-normal text-ink">Representantes</h3>
        <a href={CONSULTA_RUC_URL} target="_blank" rel="noopener noreferrer"
          className="inline-flex min-h-11 items-center gap-1.5 font-sans text-sm font-medium text-secondary underline-offset-2 hover:underline">
          <ExternalLink aria-hidden="true" className="h-4 w-4" strokeWidth={2.2} />Consulta RUC
          <span className="sr-only">(se abre en otra pestaña)</span>
        </a>
      </div>
      <p className="text-[14px] text-ink-secondary">Lo escribes tú, como figura en SUNAT. Consulta RUC no se puede leer desde aquí.</p>
      <div className="mt-3 flex flex-col gap-3">
        <TextField label="Nombre" value={rep.name} maxLength={LIMITS.repName[1]} readOnly={!editable} hint={locked}
          onChange={(e) => setRep({ ...rep, name: e.target.value })} placeholder="Ej.: como lo escribe SUNAT" />
        <TextField label="Cargo" value={rep.role} maxLength={LIMITS.repRole[1]} readOnly={!editable}
          onChange={(e) => setRep({ ...rep, role: e.target.value })} placeholder="Ej.: Gerente general" />
        {editable && (
          <div className="flex flex-col gap-1">
            <Checkbox label="Revisé la lista completa de representantes en Consulta RUC." checked={fullList} onChange={setFullList} />
            <Checkbox label={`Es la persona que lo pide${c.titular?.name ? ` (${c.titular.name})` : ''}.`} checked={isRequester} onChange={setIsRequester} />
            {c.legal.unchecked && (
              <Checkbox label="Leí en Consulta RUC que está activo y habido." checked={byHand} onChange={setByHand} />
            )}
          </div>
        )}
      </div>
    </Panel>
  )
}

// ── Middle: who asks (the identity result only) ─────────────────────────────

function Flag({ good, children }: { good: boolean; children: React.ReactNode }) {
  return good
    ? <span className="inline-flex items-center gap-1.5 font-medium text-green-d"><CircleCheck aria-hidden="true" className="h-4 w-4 shrink-0" strokeWidth={2.4} />{children}</span>
    : <span className="inline-flex items-center gap-1.5 text-ink-secondary"><CircleHelp aria-hidden="true" className="h-4 w-4 shrink-0" strokeWidth={2.4} />{children}</span>
}

function RequesterCard({ c }: { c: RucCase }) {
  const t = c.titular
  return (
    <Panel aria-labelledby="ruc-who">
      <h3 id="ruc-who" className="font-serif text-[22px] font-normal text-ink">Quién lo pide</h3>
      {!t ? (
        <p className="mt-2 text-[14.5px] text-ink-secondary">Esta inmobiliaria no tiene titular con quien comparar. No se puede aprobar.</p>
      ) : (
        <>
          <dl className="mt-2 divide-y divide-border">
            <Row label="Nombre">{t.name ?? '—'}</Row>
            {t.recordName && t.namesDiffer && <Row label="En su cuenta">{t.recordName}</Row>}
            <Row label="Celular">
              <Flag good={!!t.phonePeru}>{t.phonePeru ? 'Verificado, de Perú' : t.phoneVerified ? 'Verificado, de otro país' : 'Sin verificar'}</Flag>
            </Row>
            <Row label="Correo"><Flag good={t.emailVerified}>{t.emailVerified ? 'Verificado' : 'Sin verificar'}</Flag></Row>
            <Row label="Cuenta">
              {typeof t.accountAgeDays === 'number' ? (t.accountAgeDays === 0 ? 'Creada hoy' : t.accountAgeDays === 1 ? 'Desde hace 1 día' : `Desde hace ${t.accountAgeDays} días`) : '—'}
              <span className="block text-[13px] text-ink-secondary">Entra con {providersLabel(t.providers)}</span>
            </Row>
            <Row label="Identidad"><span className="text-ink-secondary">Sin resultado de Didit todavía</span></Row>
          </dl>
          {t.namesDiffer ? (
            <p className="mt-3 flex gap-2.5 rounded-[14px] bg-yellow-soft px-4 py-3 text-[14px] leading-5 text-ink">
              <AlertTriangle aria-hidden="true" className="mt-0.5 h-[18px] w-[18px] shrink-0" strokeWidth={2.2} />
              <span><strong className="font-medium">Los dos nombres no coinciden.</strong> Ante la duda, pide la vigencia de poder.</span>
            </p>
          ) : null}
          <p className="mt-3 flex gap-2 text-[13px] leading-[18px] text-ink-secondary">
            <Lock aria-hidden="true" className="mt-px h-3.5 w-3.5 shrink-0" strokeWidth={2.2} />
            Ves solo resultados: nunca fotos, números ni correos. Un nombre se puede copiar de Consulta RUC.
          </p>
        </>
      )}
    </Panel>
  )
}

function base64ToBlob(b64: string, type: string): Blob {
  const bin = atob(b64)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i)
  return new Blob([bytes], { type })
}

function DocumentCard({ c }: { c: RucCase }) {
  const toast = useToast()
  const d = c.document!
  const [busy, setBusy] = useState(false)
  const [image, setImage] = useState<string | null>(null)
  useEffect(() => () => { if (image) URL.revokeObjectURL(image) }, [image])
  const isPdf = d.contentType === 'application/pdf'

  // Each opening is logged on the server («document») before the file comes back.
  const open = async () => {
    setBusy(true)
    try {
      const got = await rucApi.get(c.caseId, true)
      const b64 = got.document?.base64
      if (!b64) throw new OpsError('not-found', 'Este documento ya no está disponible.')
      const blob = base64ToBlob(b64, d.contentType)
      const url = URL.createObjectURL(blob)
      if (isPdf) {
        // A PDF downloads (the site's rules allow no framed blob); an image opens here.
        const a = document.createElement('a')
        a.href = url
        a.download = `documento-${c.inmobiliaria.name ?? 'inmobiliaria'}.pdf`
        a.click()
        setTimeout(() => URL.revokeObjectURL(url), 10_000)
      } else {
        setImage(url)
      }
    } catch (err) {
      toast.show({ kind: 'error', message: err instanceof OpsError ? err.message : 'No pudimos abrir el documento.' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Panel aria-labelledby="ruc-doc">
      <h3 id="ruc-doc" className="font-serif text-[22px] font-normal text-ink">Documento recibido</h3>
      <div className="mt-3 flex items-center gap-3 rounded-[12px] bg-green-soft px-3.5 py-3">
        <FileText aria-hidden="true" className="h-5 w-5 shrink-0 text-green-d" strokeWidth={2.2} />
        <span className="min-w-0 flex-1 text-[14.5px] text-ink">
          <span className="block font-medium">{c.request?.doc === 'other' && c.request.docLabel ? c.request.docLabel : 'Vigencia de poder'}</span>
          <span className="block text-[13px] text-ink-secondary">{typeLabel(d.contentType)} · {sizeLabel(d.bytes)} · llegó {whenLabel(d.at, Date.now()).replace(/^Hoy/, 'hoy').replace(/^Ayer/, 'ayer')}</span>
        </span>
      </div>
      <Button variant="outline" size="sm" className="mt-3" isLoading={busy} onClick={() => void open()}>{isPdf ? 'Descargar PDF' : 'Ver documento'}</Button>
      <p className="mt-2 text-[13px] text-ink-secondary">Cada vez que lo abres queda en el registro. Se borra al decidir.</p>
      <Modal isOpen={!!image} onClose={() => setImage(null)} title="Documento recibido" size="wide">
        {image && <img src={image} alt="El documento que subió quien lo pide" className="max-h-[70vh] w-full rounded-[10px] object-contain" />}
      </Modal>
    </Panel>
  )
}

// ── Right: the decision ─────────────────────────────────────────────────────

function DecisionCard({ c, name, who, mine, busy, onDecide, rep, fullList, isRequester, byHand }: {
  c: RucCase; name: string; who: string; mine: boolean; busy: boolean; onDecide: (d: Decision) => Promise<boolean>
  rep: { name: string; role: string }; fullList: boolean; isRequester: boolean; byHand: boolean
}) {
  const p = c.legal.padron
  const padronBad = !c.legal.unchecked && !!p && !(p.estado === 'ACTIVO' && p.condicion === 'HABIDO')
  // A RUC that cannot be verified starts on Rechazar, so no approval message is shown for it.
  const [choice, setChoice] = useState<Choice>(padronBad ? 'reject' : 'approve')
  const [basis, setBasis] = useState<'consulta_ruc' | 'document'>(c.document ? 'document' : 'consulta_ruc')
  const [dialog, setDialog] = useState<'ask' | 'reject' | null>(null)
  const first = who.split(/\s+/)[0] || who

  const approveWhy = !mine ? 'Tómalo para decidir.'
    : !c.titular ? 'No tiene titular con quien comparar.'
      : padronBad ? 'El RUC no está activo y habido: recházalo con ese motivo.'
        : !within(rep.name, LIMITS.repName) || !within(rep.role, LIMITS.repRole) ? 'Escribe el nombre y el cargo como figuran en SUNAT.'
          : !fullList || !isRequester ? 'Marca que revisaste la lista completa y que es la persona que lo pide.'
            : c.legal.unchecked && !byHand ? 'Confirma que leíste en Consulta RUC que está activo y habido.'
              : basis === 'consulta_ruc' && !c.titular.phonePeru ? 'Sin celular peruano verificado: aprueba solo con un documento.'
                : basis === 'document' && !c.document ? 'Aún no llegó ningún documento.'
                  : undefined

  const approve = () => void onDecide({
    decision: 'approve',
    representative: { name: rep.name, role: rep.role },
    checkedFullList: true,
    isRequester: true,
    basis,
    sunatByHand: c.legal.unchecked ? byHand : false,
  })

  const initialReason: RejectReason = padronBad ? 'ruc_not_active' : 'not_representative'

  return (
    <Panel aria-labelledby="ruc-decision" className="self-start">
      <Label as="h3" id="ruc-decision">Decisión</Label>
      <ChoiceGroup<Choice>
        label="Decisión"
        wide
        className="mt-2"
        value={choice}
        onChange={setChoice}
        options={[
          { value: 'approve', title: 'Aprobar', description: 'La página muestra Verificada y ella la administra.' },
          { value: 'ask', title: 'Pedir un documento', description: 'Por ejemplo, su vigencia de poder.' },
          { value: 'reject', title: 'Rechazar', description: 'Otra persona en SUNAT, o RUC no activo o no habido.' },
        ]}
      />

      {choice === 'approve' ? (
        <>
          {c.document && (
            <div className="mt-4">
              <Label as="p">Te basas en</Label>
              <SegmentedControl<'consulta_ruc' | 'document'>
                label="Te basas en"
                className="mt-2 w-full"
                value={basis}
                onChange={setBasis}
                options={[{ value: 'consulta_ruc', label: 'Consulta RUC' }, { value: 'document', label: 'El documento' }]}
              />
            </div>
          )}
          <div className="mt-4"><MessagePreview who={first} message={approvedMessage(name)} /></div>
          <Button variant="main" className="mt-4 w-full" isLoading={busy} disabled={!!approveWhy} reason={approveWhy} onClick={approve}>
            Aprobar y avisar
          </Button>
        </>
      ) : (
        <Button variant="main" className="mt-4 w-full" disabled={!mine} reason={mine ? undefined : 'Tómalo para decidir.'} onClick={() => setDialog(choice)}>
          Continuar
        </Button>
      )}

      <AskDialog
        open={dialog === 'ask'} onClose={() => setDialog(null)} name={name} who={first} busy={busy}
        emailVerified={!!c.titular?.emailVerified}
        onSend={async (doc, docLabel) => {
          if (await onDecide(doc === 'other' ? { decision: 'ask', doc, docLabel } : { decision: 'ask', doc })) setDialog(null)
        }}
      />
      <RejectDialog
        open={dialog === 'reject'} onClose={() => setDialog(null)} name={name} who={first} busy={busy} initial={initialReason}
        onReject={async (reason, reasonText, representativeInitials) => {
          const d: Decision = reason === 'other' ? { decision: 'reject', reason, reasonText }
            : reason === 'not_representative' && representativeInitials ? { decision: 'reject', reason, representativeInitials }
              : { decision: 'reject', reason }
          if (await onDecide(d)) setDialog(null)
        }}
      />
    </Panel>
  )
}

// ── A decided case ──────────────────────────────────────────────────────────

function Closed({ c, busy, onReopen }: { c: RucCase; busy: boolean; onReopen: () => void }) {
  const name = c.inmobiliaria.name ?? 'La inmobiliaria'
  const state = c.inmobiliaria.rucState
  if (state === 'verified') {
    return (
      <div className="flex flex-col gap-3 rounded-[14px] bg-green-soft px-4 py-3 sm:flex-row sm:items-center">
        <span className="flex min-w-0 flex-1 flex-col items-start gap-2 text-[14.5px] text-ink sm:flex-row sm:items-center sm:gap-2.5">
          <span className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full bg-white px-2.5 font-sans text-[13px] font-medium uppercase tracking-[0.3px] text-green-d">
            <BadgeCheck aria-hidden="true" className="h-4 w-4" strokeWidth={2.4} />Verificada
          </span>
          <span>La página de {name} ya muestra Verificada. El caso se cerró.</span>
        </span>
        <Button variant="outline" size="sm" className="self-start sm:self-auto" isLoading={busy} onClick={onReopen}>Reabrir</Button>
      </div>
    )
  }
  if (state === 'rejected') {
    return (
      <div className="flex flex-col gap-3 rounded-[14px] bg-surface-muted px-4 py-3 sm:flex-row sm:items-center">
        <span className="min-w-0 flex-1 text-[14.5px] text-ink"><strong className="font-medium">No verificada.</strong> {name} sigue funcionando, sin la insignia. El caso se cerró.</span>
        <Button variant="outline" size="sm" className="self-start sm:self-auto" isLoading={busy} onClick={onReopen}>Reabrir</Button>
      </div>
    )
  }
  return <Panel><EmptyQueue line="Este caso ya no está abierto: se cerró sin decisión." /></Panel>
}
