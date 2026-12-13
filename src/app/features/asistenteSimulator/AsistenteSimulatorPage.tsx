// AS-01 — /app/asistente-simulador: write as a buyer, la asistente answers
// through her real runtime (platform spec 06 §11.9). Team only (TeamGuard in
// App.tsx) and only while the `asistenteSimulator` switch is on; the server
// checks both again. Nothing here is sent by WhatsApp.
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Navigate } from 'react-router-dom'
import { useSetPageMeta } from '@/app/components/shell/pageMetaContext'
import { Button, Card, PageSkeleton, TextField } from '@/app/components/ui'
import { useCapabilitySwitchState } from '@/lib/capabilitySwitches'
import {
  SIMULATOR_SWITCH, TEXT_MAX, newMessageId, readSimulation, sendBuyerMessage, startSimulation, type SimState,
} from './simulatorService'

const PAGE = 'w-full max-w-3xl px-4 py-6 sm:px-6 sm:py-8'
const POLL_MS = 1500
const POLL_FOR_MS = 60_000

export const COPY = {
  title: 'Simulador de la asistente',
  intro: 'Escribe como un comprador. La asistente responde como lo haría en WhatsApp, con lo publicado. Nada se envía por WhatsApp.',
  listing: 'Código de la publicación',
  listingHint: 'Una publicación que atiendes tú: el código al final de su enlace.',
  buyer: 'Nombre del comprador (opcional)',
  start: 'Empezar',
  newBuyer: 'Nuevo comprador',
  message: 'Mensaje del comprador',
  send: 'Enviar',
  typing: 'La asistente está escribiendo…',
  handoff: (name: string) => `La asistente le pasó el chat a ${name}. En WhatsApp, ${name} seguiría desde aquí.`,
  optedOut: 'El comprador pidió que no le escriban más.',
  questions: (name: string) => `Consultas para ${name}`,
  autoQuestion: 'creada por el sistema',
  chatWith: (name: string) => `Chat con la asistente de ${name}`,
  cancelled: 'No enviado',
  turn: 'Último turno',
  cost: (micros: number) => `US$ ${(micros / 1_000_000).toFixed(4).replace('.', ',')}`,
  usage: (u: { in: number; cacheRead: number; cacheWrite: number; out: number; calls: number; judgeCalls: number }) =>
    `${u.calls + u.judgeCalls} llamadas · tokens: ${u.in} nuevos, ${u.cacheRead} de caché, ${u.cacheWrite} a caché, ${u.out} de salida`,
  photo: 'Foto de la publicación',
}

const OUTCOMES: Record<string, string> = {
  answered: 'Respondió',
  handoff: 'Pasó el chat',
  front_door_handoff: 'Pasó el chat (pidió hablar con una persona)',
  turn_limit: 'Pasó el chat (límite de mensajes del día)',
  never_silent: 'Respuesta fija (no tenía qué decir)',
  privacy_line: 'Respuesta fija de privacidad (le preguntaron por otras personas)',
  blocked: 'Respuesta de respaldo (no pasó la revisión)',
  refusal: 'Respuesta de respaldo (el modelo se negó)',
  error: 'Respuesta de respaldo (el modelo no respondió)',
  cost_ceiling: 'Respuesta de respaldo (tope de gasto del día)',
  cards_refused: 'Respuesta de respaldo (no pudo leer las publicaciones)',
  cancelled_at_reserve: 'No envió nada (el agente tomó el chat)',
  off: 'No respondió (apagada para este agente)',
  not_hers: 'No respondió (el chat lo tiene el agente)',
  stock_reply: 'Respuesta fija (saludo o agradecimiento)',
}

export default function AsistenteSimulatorPage() {
  const on = useCapabilitySwitchState(SIMULATOR_SWITCH)
  if (on === 'loading') return <div className={PAGE}><PageSkeleton rows={3} /></div>
  if (!on) return <Navigate to="/app" replace />
  return <Simulator />
}

function Simulator() {
  useSetPageMeta({ title: COPY.title })
  const [listingId, setListingId] = useState('')
  const [buyerName, setBuyerName] = useState('')
  const [conv, setConv] = useState<{ convId: string; asesor: string } | null>(null)
  const [state, setState] = useState<SimState | null>(null)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pollUntil, setPollUntil] = useState(0)
  const endRef = useRef<HTMLDivElement>(null)
  // One id per typed message, kept until the send succeeds: a retry is stored once.
  const pendingId = useRef<{ text: string; id: string } | null>(null)

  const refresh = useCallback(async (convId: string) => {
    const r = await readSimulation(convId)
    if (r.ok) setState(r.state)
    else setError(r.message)
    return r
  }, [])

  // Poll while she may still be answering: until she has answered, or a minute.
  const [tick, setTick] = useState(0)
  useEffect(() => {
    if (!conv || !pollUntil) return undefined
    let stop = false
    const timer = window.setTimeout(async () => {
      const r = await refresh(conv.convId)
      if (stop) return
      if ((r.ok && !r.state.pending) || Date.now() > pollUntil) setPollUntil(0)
      else setTick((n) => n + 1)
    }, POLL_MS)
    return () => { stop = true; window.clearTimeout(timer) }
  }, [conv, pollUntil, tick, refresh])

  useEffect(() => {
    endRef.current?.scrollIntoView?.({ block: 'end' })
  }, [state?.messages.length])

  async function onStart(e: FormEvent) {
    e.preventDefault()
    if (!listingId.trim() || busy) return
    setBusy(true)
    setError(null)
    const r = await startSimulation(listingId, buyerName)
    setBusy(false)
    if (!r.ok) { setError(r.message); return }
    setConv({ convId: r.convId, asesor: r.asesorFirstName })
    setState(null)
  }

  async function onSend(e: FormEvent) {
    e.preventDefault()
    const t = text.trim()
    if (!conv || !t || busy) return
    setBusy(true)
    setError(null)
    if (!pendingId.current || pendingId.current.text !== t) pendingId.current = { text: t, id: newMessageId() }
    const r = await sendBuyerMessage(conv.convId, pendingId.current.id, t)
    setBusy(false)
    if (!r.ok) { setError(r.message); return }
    pendingId.current = null
    setText('')
    await refresh(conv.convId)
    setPollUntil(Date.now() + POLL_FOR_MS)
  }

  function onNewBuyer() {
    setConv(null)
    setState(null)
    setText('')
    setError(null)
    setPollUntil(0)
  }

  return (
    <div className={PAGE}>
      <h1 className="font-serif text-[28px] font-normal leading-9 text-ink">{COPY.title}</h1>
      <p className="mt-2 font-sans text-base text-ink-secondary">{COPY.intro}</p>

      {error && <p role="alert" className="mt-4 rounded-lg bg-red-soft px-4 py-3 font-sans text-base text-error-strong">{error}</p>}

      {!conv ? (
        <Card className="mt-5">
          <form onSubmit={onStart} className="flex flex-col gap-4">
            <TextField label={COPY.listing} hint={COPY.listingHint} value={listingId} onChange={(e) => setListingId(e.target.value)} autoComplete="off" />
            <TextField label={COPY.buyer} value={buyerName} maxLength={60} onChange={(e) => setBuyerName(e.target.value)} autoComplete="off" />
            <div>
              <Button type="submit" variant="main" isLoading={busy} disabled={!listingId.trim()}>{COPY.start}</Button>
            </div>
          </form>
        </Card>
      ) : (
        <Card className="mt-5" aria-label={COPY.chatWith(conv.asesor)}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-serif text-[22px] font-normal text-ink">{COPY.chatWith(conv.asesor)}</h2>
            <Button type="button" variant="outline" size="sm" onClick={onNewBuyer}>{COPY.newBuyer}</Button>
          </div>

          <div className="mt-4 flex max-h-[60vh] min-h-48 flex-col gap-2 overflow-y-auto rounded-xl bg-cream p-3" aria-live="polite">
            {(state?.messages ?? []).map((m) => <Bubble key={m.id} m={m} />)}
            {state?.pending && state.responder === 'asistente' && (
              <p className="font-sans text-small text-ink-tertiary">{COPY.typing}</p>
            )}
            {state?.handoff && <Notice>{COPY.handoff(conv.asesor)}</Notice>}
            {state?.optedOut && <Notice>{COPY.optedOut}</Notice>}
            <div ref={endRef} />
          </div>

          <form onSubmit={onSend} className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
            <label className="min-w-0 flex-1">
              <span className="font-sans text-sm font-medium uppercase text-ink-secondary">{COPY.message}</span>
              <textarea
                value={text}
                maxLength={TEXT_MAX}
                rows={2}
                onChange={(e) => setText(e.target.value)}
                className="mt-1 block w-full resize-y rounded-lg border border-separator bg-white px-3 py-2 font-sans text-base text-ink focus:border-secondary focus:outline-none focus:ring-2 focus:ring-secondary"
              />
            </label>
            <Button type="submit" variant="main" isLoading={busy} disabled={!text.trim()}>{COPY.send}</Button>
          </form>

          {state?.questions.length ? (
            <div className="mt-5">
              <h3 className="font-sans text-sm font-medium uppercase text-ink-secondary">{COPY.questions(conv.asesor)}</h3>
              <ul className="mt-2 flex flex-col gap-1">
                {state.questions.map((q, i) => (
                  <li key={i} className="font-sans text-base text-ink">
                    {q.question}{q.auto && <span className="text-ink-tertiary"> · {COPY.autoQuestion}</span>}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {state?.lastTurn && (
            <p className="mt-4 font-sans text-small text-ink-tertiary">
              {COPY.turn}: {OUTCOMES[state.lastTurn.outcome ?? ''] ?? state.lastTurn.outcome}
              {state.lastTurn.tools.length ? ` · ${state.lastTurn.tools.join(', ')}` : ''}
              {state.lastTurn.failures.length ? ` · revisión: ${state.lastTurn.failures.join(', ')}` : ''}
              {` · ${COPY.cost(state.lastTurn.costMicros)}`}
              {state.lastTurn.usage ? ` · ${COPY.usage(state.lastTurn.usage)}` : ''}
            </p>
          )}
        </Card>
      )}
    </div>
  )
}

function Notice({ children }: { children: React.ReactNode }) {
  return <p className="self-center rounded-full bg-yellow-soft px-3 py-1 text-center font-sans text-small text-ink">{children}</p>
}

function Bubble({ m }: { m: SimState['messages'][number] }) {
  const mine = m.author === 'buyer'
  const cls = mine ? 'self-end bg-white text-ink' : 'self-start bg-green-soft text-ink'
  return (
    <div className={`max-w-[85%] rounded-2xl px-3 py-2 font-sans text-base ${cls} ${m.sendState === 'cancelled' ? 'opacity-50' : ''}`}>
      {m.type === 'image'
        ? m.photoUrls.map((u) => <img key={u} src={u} alt={COPY.photo} className="max-h-60 rounded-lg" loading="lazy" />)
        : <p className="whitespace-pre-wrap break-words">{m.text}</p>}
      {m.sendState === 'cancelled' && <p className="mt-1 text-small text-ink-tertiary">{COPY.cancelled}</p>}
    </div>
  )
}
