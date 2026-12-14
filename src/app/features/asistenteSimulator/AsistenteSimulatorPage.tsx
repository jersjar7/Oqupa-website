// AS-01 — /app/asistente-simulador: write as a buyer, la asistente answers
// through her real runtime (platform spec 06 §11.9). Team only (TeamGuard in
// App.tsx) and only while the `asistenteSimulator` switch is on; the server
// checks both again. Nothing here is sent by WhatsApp.
//
// AS-02 (06 §12.7): come back as the same buyer, close the day (an on-demand
// summary, as after a night), answer her questions as the asesor, and a
// debug panel that says what she remembers and where each fact came from.
//
// AS-07: voice notes — the buyer records or uploads one (it reaches her as his
// words), and the asesor answers her questions by voice (the text lands in
// the answer box for him to check and save).
// AS-04 (06 §5): the message counter — the teammate's own test counter, which
// can be put at a number to run the gate (695 → a text with 4 photos → 700),
// and "Enviar como asesor": an echo, as if he wrote from his own WhatsApp.
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Navigate } from 'react-router-dom'
import { useSetPageMeta } from '@/app/components/shell/pageMetaContext'
import { Button, Card, PageSkeleton, TextField } from '@/app/components/ui'
import { useCapabilitySwitchState } from '@/lib/capabilitySwitches'
import {
  CAP, SIMULATOR_SWITCH, TEXT_MAX, VOICE_MAX_BYTES, answerQuestion, closeDay, listSimulations, newMessageId, parseCounterInput,
  readSimulation, sendAsesorEcho, sendBuyerMessage, sendBuyerVoice, setTestCounter, startSimulation, transcribeVoice,
  type MemoryFact, type NextDayStatus, type SimConversation, type SimState,
} from './simulatorService'
import { COPY as VOICE_COPY, VoiceNoteButton } from './VoiceNoteButton'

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
  buyerVoice: 'del comprador',
  asesorVoice: 'del asesor',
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
  // AS-02 — memory
  showEarlier: 'Volver como un comprador anterior',
  noEarlier: 'Todavía no tienes chats de prueba.',
  resume: (buyer: string) => `Volver como ${buyer || 'el comprador'}`,
  nextDay: 'Pasar al día siguiente',
  nextDayHint: 'Cierra el día de este comprador como si hubiera pasado la noche: la asistente resume lo conversado y desde ahora lo recuerda por el resumen y los datos guardados.',
  nextDayDone: {
    stored: 'Listo: día cerrado. Lo que escriba ahora se responde con el resumen y los datos guardados.',
    nothing: 'No hay mensajes nuevos que resumir.',
    pending: 'Espera a que la asistente responda y vuelve a intentarlo.',
    cost_ceiling: 'Se alcanzó el tope de gasto del día de este asesor.',
    other: 'No se pudo resumir. Vuelve a intentarlo.',
  } as Record<NextDayStatus, string>,
  refresh: 'Actualizar',
  memoryTitle: 'Lo que recuerda de este comprador',
  noFacts: 'Todavía no guardó datos de este comprador.',
  summariesTitle: 'Resúmenes de días anteriores',
  replaced: 'reemplazado por uno más nuevo',
  hidden: 'oculto por la revisión nocturna',
  fromBuyer: (when: string, text: string) => `Lo dijo el comprador el ${when}: «${text}»`,
  fromBuyerNoText: 'Lo dijo el comprador (mensaje no disponible)',
  fromAsesor: (name: string, q: string) => `Respuesta de ${name} a «${q}»`,
  by: { rules: 'leído por el sistema', summary: 'tomado del resumen', asesor: 'respuesta del asesor' } as Record<string, string>,
  summaryLine: (from: string, to: string, n: number) => `Del ${from} al ${to} · ${n} mensaje${n === 1 ? '' : 's'}`,
  answerLabel: (name: string, q: string) => `Respuesta de ${name} a «${q}»`,
  saveAnswer: 'Guardar respuesta',
  answered: (a: string) => `Respuesta: ${a}`,
  // AS-04 — the message counter
  sendAsAsesor: 'Enviar como asesor',
  sendAsAsesorHint: (name: string) => `«Enviar como asesor» es como si ${name} escribiera desde su propio WhatsApp: la asistente se calla en este chat y ese mensaje no cuenta.`,
  fromAsesorWhatsApp: (name: string) => `${name}, desde su WhatsApp`,
  counterTitle: 'Mensajes de la asistente este mes (contador de prueba)',
  counter: (n: number) => `Llevas ${n} de ${CAP} mensajes este mes.`,
  paused: (resumesOn: string) => `En pausa hasta el 1 de ${MONTHS[Number(resumesOn.slice(5, 7)) - 1] ?? ''}: no responde a nadie.`,
  counterLabel: 'Poner el contador en',
  counterHint: `Solo tu contador de prueba, de 0 a ${CAP}. Los avisos de 700, 900 y 950 te llegan a ti.`,
  counterSet: 'Poner',
  counterBad: `Escribe un número entero de 0 a ${CAP}.`,
  turnMemory: (m: { facts: number; summaries: number; verbatim: number }) =>
    `memoria: ${m.facts} dato${m.facts === 1 ? '' : 's'}, ${m.summaries} resumen${m.summaries === 1 ? '' : 'es'}, ${m.verbatim} mensaje${m.verbatim === 1 ? '' : 's'} completo${m.verbatim === 1 ? '' : 's'}`,
}

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']

/** "13 dic. 16:05" in Piura's time. */
function when(ms: number | null): string {
  if (ms === null) return ''
  return new Date(ms).toLocaleString('es-PE', { timeZone: 'America/Lima', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false })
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
  capped: 'No respondió (en pausa: llegó al límite de mensajes del mes)',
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
  const pendingId = useRef<{ text: string; id: string; who: 'buyer' | 'asesor' } | null>(null)
  const [counterInput, setCounterInput] = useState('')
  const pendingVoice = useRef<{ audio: string; id: string } | null>(null)
  const pendingNote = useRef<{ audio: string; id: string } | null>(null)
  const [earlier, setEarlier] = useState<SimConversation[] | null>(null)
  const [dayNote, setDayNote] = useState<string | null>(null)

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
    await sendAs('buyer')
  }

  // The buyer's message, or the asesor's from his own WhatsApp (an echo, AS-04).
  async function sendAs(who: 'buyer' | 'asesor') {
    const t = text.trim()
    if (!conv || !t || busy) return
    setBusy(true)
    setError(null)
    if (!pendingId.current || pendingId.current.text !== t || pendingId.current.who !== who) pendingId.current = { text: t, id: newMessageId(), who }
    const r = who === 'asesor'
      ? await sendAsesorEcho(conv.convId, pendingId.current.id, t)
      : await sendBuyerMessage(conv.convId, pendingId.current.id, t)
    setBusy(false)
    if (!r.ok) { setError(r.message); return }
    pendingId.current = null
    setText('')
    await refresh(conv.convId)
    setPollUntil(Date.now() + POLL_FOR_MS)
  }

  /** The buyer's voice note: one id per recording, kept until it is sent, so a retried send is stored once. */
  async function onBuyerVoice(audio: string): Promise<string | null> {
    if (!conv) return null
    setError(null)
    if (!pendingVoice.current || pendingVoice.current.audio !== audio) pendingVoice.current = { audio, id: newMessageId() }
    const r = await sendBuyerVoice(conv.convId, pendingVoice.current.id, audio)
    if (!r.ok) return r.message
    pendingVoice.current = null
    await refresh(conv.convId)
    setPollUntil(Date.now() + POLL_FOR_MS)
    return null
  }

  async function onAsesorVoice(audio: string): Promise<{ text: string } | { error: string }> {
    if (!conv) return { error: '' }
    // One id per recording, kept for a retry of the same audio: heard once.
    if (!pendingNote.current || pendingNote.current.audio !== audio) pendingNote.current = { audio, id: newMessageId() }
    const r = await transcribeVoice(conv.convId, audio, pendingNote.current.id)
    if (r.ok) pendingNote.current = null
    return r.ok ? { text: r.text } : { error: r.message }
  }

  function onNewBuyer() {
    pendingVoice.current = null
    pendingNote.current = null
    setConv(null)
    setState(null)
    setText('')
    setError(null)
    setPollUntil(0)
    setDayNote(null)
  }

  async function onShowEarlier() {
    if (busy) return
    setBusy(true)
    setError(null)
    const r = await listSimulations()
    setBusy(false)
    if (!r.ok) { setError(r.message); return }
    setEarlier(r.conversations)
  }

  async function onResume(c: SimConversation) {
    setConv({ convId: c.convId, asesor: c.asesorFirstName })
    setState(null)
    setDayNote(null)
    setError(null)
    await refresh(c.convId)
  }

  async function onNextDay() {
    if (!conv || busy) return
    setBusy(true)
    setError(null)
    const r = await closeDay(conv.convId)
    setBusy(false)
    if (!r.ok) { setError(r.message); return }
    setDayNote(COPY.nextDayDone[r.status])
    await refresh(conv.convId)
  }

  async function onSetCounter(e: FormEvent) {
    e.preventDefault()
    if (!conv || busy) return
    const n = parseCounterInput(counterInput)
    if (n === null) { setError(COPY.counterBad); return }
    setBusy(true)
    setError(null)
    const r = await setTestCounter(n)
    setBusy(false)
    if (!r.ok) { setError(r.message); return }
    setCounterInput('')
    await refresh(conv.convId)
  }

  async function onAnswer(questionId: string, answer: string) {
    if (!conv) return false
    setError(null)
    const r = await answerQuestion(conv.convId, questionId, answer)
    if (!r.ok) { setError(r.message); return false }
    await refresh(conv.convId)
    return true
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
          <div className="mt-5 border-t border-separator pt-4">
            {earlier === null ? (
              <Button type="button" variant="outline" size="sm" onClick={onShowEarlier}>{COPY.showEarlier}</Button>
            ) : earlier.length === 0 ? (
              <p className="font-sans text-base text-ink-secondary">{COPY.noEarlier}</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {earlier.map((c) => (
                  <li key={c.convId} className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-sans text-base text-ink">
                      {c.buyerName || '—'}
                      {c.lastMessageAtMs !== null && <span className="text-ink-tertiary"> · {when(c.lastMessageAtMs)}</span>}
                    </span>
                    <Button type="button" variant="outline" size="sm" onClick={() => onResume(c)}>{COPY.resume(c.buyerName)}</Button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Card>
      ) : (
        <Card className="mt-5" aria-label={COPY.chatWith(conv.asesor)}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-serif text-[22px] font-normal text-ink">{COPY.chatWith(conv.asesor)}</h2>
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => refresh(conv.convId)}>{COPY.refresh}</Button>
              <Button type="button" variant="outline" size="sm" onClick={onNewBuyer}>{COPY.newBuyer}</Button>
            </div>
          </div>

          <div className="mt-4 flex max-h-[60vh] min-h-48 flex-col gap-2 overflow-y-auto rounded-xl bg-cream p-3" aria-live="polite">
            {(state?.messages ?? []).map((m) => <Bubble key={m.id} m={m} asesor={conv.asesor} />)}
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
            <div className="flex flex-wrap gap-2">
              <Button type="submit" variant="main" isLoading={busy} disabled={!text.trim()}>{COPY.send}</Button>
              <Button type="button" variant="outline" isLoading={busy} disabled={!text.trim()} onClick={() => sendAs('asesor')}>{COPY.sendAsAsesor}</Button>
            </div>
          </form>
          <div className="mt-3">
            <VoiceNoteButton who={COPY.buyerVoice} maxBytes={VOICE_MAX_BYTES} onAudio={onBuyerVoice} disabled={busy} />
          </div>
          <p className="mt-2 font-sans text-small text-ink-tertiary">{COPY.sendAsAsesorHint(conv.asesor)}</p>

          <section className="mt-5 rounded-xl border border-separator bg-white p-4" aria-label={COPY.counterTitle}>
            <h3 className="font-sans text-sm font-medium uppercase text-ink-secondary">{COPY.counterTitle}</h3>
            {state?.usage && (
              <p className="mt-2 font-sans text-base text-ink">
                {COPY.counter(state.usage.count)}
                {state.usage.paused && <span className="block text-ink-secondary">{COPY.paused(state.usage.resumesOn)}</span>}
              </p>
            )}
            <form onSubmit={onSetCounter} className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-end">
              <div className="min-w-0 flex-1">
                <TextField label={COPY.counterLabel} hint={COPY.counterHint} value={counterInput} inputMode="numeric" maxLength={3} onChange={(e) => setCounterInput(e.target.value)} autoComplete="off" />
              </div>
              <Button type="submit" variant="outline" size="sm" isLoading={busy} disabled={!counterInput.trim()}>{COPY.counterSet}</Button>
            </form>
          </section>

          <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center">
            <Button type="button" variant="outline" size="sm" isLoading={busy} onClick={onNextDay}>{COPY.nextDay}</Button>
            <p className="font-sans text-small text-ink-tertiary">{dayNote ?? COPY.nextDayHint}</p>
          </div>

          {state?.questions.length ? (
            <div className="mt-5">
              <h3 className="font-sans text-sm font-medium uppercase text-ink-secondary">{COPY.questions(conv.asesor)}</h3>
              <ul className="mt-2 flex flex-col gap-3">
                {state.questions.map((q, i) => (
                  <li key={q.id || i} className="font-sans text-base text-ink">
                    {q.question}{q.auto && <span className="text-ink-tertiary"> · {COPY.autoQuestion}</span>}
                    {q.status === 'answered' && q.answer
                      ? <p className="text-ink-secondary">{COPY.answered(q.answer)}</p>
                      : q.id ? <AnswerForm label={COPY.answerLabel(conv.asesor, q.question)} onSave={(a) => onAnswer(q.id, a)} onVoice={onAsesorVoice} /> : null}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {state && <MemoryPanel state={state} asesor={conv.asesor} />}

          {state?.lastTurn && (
            <p className="mt-4 font-sans text-small text-ink-tertiary">
              {COPY.turn}: {OUTCOMES[state.lastTurn.outcome ?? ''] ?? state.lastTurn.outcome}
              {state.lastTurn.tools.length ? ` · ${state.lastTurn.tools.join(', ')}` : ''}
              {state.lastTurn.failures.length ? ` · revisión: ${state.lastTurn.failures.join(', ')}` : ''}
              {` · ${COPY.cost(state.lastTurn.costMicros)}`}
              {state.lastTurn.usage ? ` · ${COPY.usage(state.lastTurn.usage)}` : ''}
              {state.lastTurn.memory ? ` · ${COPY.turnMemory(state.lastTurn.memory)}` : ''}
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

function Bubble({ m, asesor }: { m: SimState['messages'][number]; asesor: string }) {
  const cls = m.author === 'buyer' ? 'self-end bg-white text-ink'
    : m.author === 'asesor' ? 'self-start border border-separator bg-white text-ink' : 'self-start bg-green-soft text-ink'
  return (
    <div className={`max-w-[85%] rounded-2xl px-3 py-2 font-sans text-base ${cls} ${m.sendState === 'cancelled' ? 'opacity-50' : ''}`}>
      {m.type === 'voice' && (
        <p className="font-sans text-sm font-medium uppercase text-ink-secondary">{VOICE_COPY.badge(m.seconds ?? 0)}</p>
      )}
      {m.author === 'asesor' && <p className="text-small text-ink-secondary">{COPY.fromAsesorWhatsApp(asesor)}</p>}
      {m.type === 'image'
        ? m.photoUrls.map((u) => <img key={u} src={u} alt={COPY.photo} className="max-h-60 rounded-lg" loading="lazy" />)
        : <p className="whitespace-pre-wrap break-words">{m.text}</p>}
      {m.sendState === 'cancelled' && <p className="mt-1 text-small text-ink-tertiary">{COPY.cancelled}</p>}
    </div>
  )
}

function AnswerForm({ label, onSave, onVoice }: {
  label: string
  onSave: (answer: string) => Promise<boolean>
  onVoice: (audio: string) => Promise<{ text: string } | { error: string }>
}) {
  const [value, setValue] = useState('')
  const [saving, setSaving] = useState(false)
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!value.trim() || saving) return
    setSaving(true)
    const ok = await onSave(value)
    setSaving(false)
    if (ok) setValue('')
  }
  return (
    <div className="mt-2 flex flex-col gap-2">
      <form onSubmit={submit} className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <label className="min-w-0 flex-1">
          <span className="sr-only">{label}</span>
          <textarea
            aria-label={label}
            value={value}
            maxLength={500}
            rows={1}
            onChange={(e) => setValue(e.target.value)}
            className="block w-full resize-y rounded-lg border border-separator bg-white px-3 py-2 font-sans text-base text-ink focus:border-secondary focus:outline-none focus:ring-2 focus:ring-secondary"
          />
        </label>
        <Button type="submit" variant="outline" size="sm" isLoading={saving} disabled={!value.trim()}>{COPY.saveAnswer}</Button>
      </form>
      <VoiceNoteButton
        who={COPY.asesorVoice}
        maxBytes={VOICE_MAX_BYTES}
        disabled={saving}
        onAudio={async (audio) => {
          const r = await onVoice(audio)
          if ('error' in r) return r.error
          // His words land in the box (cut to the answer's 500 characters) for him to check and save.
          setValue(r.text.slice(0, 500))
          return null
        }}
      />
    </div>
  )
}

function factSource(f: MemoryFact, asesor: string): string {
  if (f.source.kind === 'asesor_answer') return COPY.fromAsesor(asesor, f.source.question ?? '')
  return f.source.text !== null ? COPY.fromBuyer(when(f.source.atMs), f.source.text) : COPY.fromBuyerNoText
}

function MemoryPanel({ state, asesor }: { state: SimState; asesor: string }) {
  const { facts, summaries } = state.memory
  return (
    <section className="mt-5 rounded-xl border border-separator bg-white p-4" aria-label={COPY.memoryTitle}>
      <h3 className="font-sans text-sm font-medium uppercase text-ink-secondary">{COPY.memoryTitle}</h3>
      {facts.length === 0 ? (
        <p className="mt-2 font-sans text-base text-ink-secondary">{COPY.noFacts}</p>
      ) : (
        <ul className="mt-2 flex flex-col gap-3">
          {facts.map((f) => (
            <li key={f.id} className={`font-sans text-base ${f.current ? 'text-ink' : 'text-ink-tertiary'}`}>
              <p className={f.current ? '' : 'line-through'}>{f.fact}</p>
              <p className="text-small text-ink-secondary">
                {factSource(f, asesor)}
                {f.extractedBy && COPY.by[f.extractedBy] ? ` · ${COPY.by[f.extractedBy]}` : ''}
              </p>
              {f.drift ? <p className="text-small text-ink-tertiary">{COPY.hidden}</p>
                : !f.current ? <p className="text-small text-ink-tertiary">{COPY.replaced}</p> : null}
            </li>
          ))}
        </ul>
      )}
      {summaries.length > 0 && (
        <>
          <h3 className="mt-4 font-sans text-sm font-medium uppercase text-ink-secondary">{COPY.summariesTitle}</h3>
          <ul className="mt-2 flex flex-col gap-3">
            {summaries.map((x) => (
              <li key={x.id} className={`font-sans text-base ${x.drift ? 'text-ink-tertiary' : 'text-ink'}`}>
                <p className="text-small text-ink-secondary">{COPY.summaryLine(when(x.firstAtMs), when(x.toAtMs), x.messageCount)}</p>
                <p>{x.bullets.join(' ')}</p>
                {x.drift && <p className="text-small text-ink-tertiary">{COPY.hidden}</p>}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}
