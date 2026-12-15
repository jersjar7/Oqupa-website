import { useCallback, useEffect, useId, useState } from 'react'
import { useParams } from 'react-router-dom'
import { AlertCircle, Archive, BookOpen, FileText, Mail, MapPin } from 'lucide-react'
import { BackLink, Button, Checkbox, ConfirmDialog, EmptyState, PageSkeleton, TextField } from '@/app/components/ui'
import { FIELD_FOCUS } from '@/app/components/ui/states'
import { ToastProvider, useToast } from '@/app/components/ui/Toast'
import { useSetPageMeta } from '@/app/components/shell/pageMetaContext'
import { downloadPdf, libroApi, LibroError, type HojaOpen, type PaymentCandidate } from '../libroApi'
import { answeredLine, limaDay, limaWhen, longDay, money, plazo, shortDay } from '../libroFormat'
import { DuePill, Label, Panel, useLibroTitle } from '../components/LibroBits'

/**
 * PUB-05 — one Hoja (concepts w-ops-libro-detail and w-ops-libro-sent). Left,
 * the Hoja exactly as filed, every Anexo I field in the same words as the
 * copy and the PDF (the server sends the rows). Right, what the team did —
 * the team refund that answers a complaint (refundFromHoja, Reclamos area
 * only; not the owner's own refund in Pagos) — and the written answer, final
 * once sent. Answered, it shows «respondida y guardada»: the answer, its date
 * against the plazo, the history, the PDF and how long it is kept.
 */
export default function LibroHojaPage() {
  return (
    <ToastProvider>
      <Hoja />
    </ToastProvider>
  )
}

function Hoja() {
  useSetPageMeta({ title: useLibroTitle(), accessArea: 'reclamos' })
  const { number = '' } = useParams()
  const [data, setData] = useState<HojaOpen | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      setData(await libroApi.open(number))
      setError(null)
    } catch (err) {
      setData(null)
      setError(err instanceof LibroError ? err.message : 'No pudimos abrir la hoja. Intenta de nuevo.')
    }
  }, [number])

  useEffect(() => { void load() }, [load])

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <BackLink to="/app/reclamos">Libro de Reclamaciones</BackLink>
      {error ? (
        <div className="mt-5 rounded-card bg-white px-6 py-12 shadow-card inset-ring-1 inset-ring-border/70">
          <EmptyState icon={<BookOpen className="h-[26px] w-[26px]" strokeWidth={2} />} tone="muted" title={error} />
        </div>
      ) : !data ? (
        <PageSkeleton rows={3} className="mt-5" />
      ) : (
        <HojaView data={data} reload={load} />
      )}
    </div>
  )
}

function HojaView({ data, reload }: { data: HojaOpen; reload: () => Promise<void> }) {
  const h = data.hoja
  const answered = h.status === 'answered' && h.answer
  const noun = h.handledAs === 'queja' ? 'la queja' : 'el reclamo'
  const p = typeof h.daysLeft === 'number' ? plazo(h.daysLeft) : null
  const due = p
    ? p.late ? `Venció el ${shortDay(h.dueDate)} · ${p.text.toLowerCase()}`
      : h.daysLeft === 0 ? `Vence hoy, ${shortDay(h.dueDate)}`
      : `Vence ${shortDay(h.dueDate)} · ${p.text.toLowerCase()}`
    : ''

  return (
    <>
      <div className="mt-4 flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <h2 className="font-serif text-[28px] font-normal leading-9 text-ink">
            {answered ? `${h.handledAs === 'queja' ? 'Queja' : 'Reclamo'} de ${h.consumer.name ?? 'sin nombre'}` : `Responder ${noun}`}
          </h2>
          <p className="mt-0.5 text-[15px] leading-[22px] text-ink-secondary">
            {answered ? `Llegó el ${shortDay(h.filedDate)}` : `${h.consumer.name} · llegó el ${shortDay(h.filedDate)}`}
            {h.burst && ' · llegó entre muchas desde una misma conexión'}
          </p>
        </div>
        <div className="shrink-0">
          {answered
            ? <DuePill tone={h.answer!.onTime ? 'done' : 'late'}>{answeredLine(h.answer!.answerDate, h.answer!.onTime)}</DuePill>
            : p && <DuePill tone={p.late ? 'late' : p.urgent ? 'urgent' : 'neutral'}>{due}</DuePill>}
        </div>
      </div>

      <div className="mt-5 grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <HojaSheet data={data} />
        <div className="flex min-w-0 flex-col gap-5">
          {answered ? (
            <>
              <SentAnswer data={data} />
              <History data={data} />
            </>
          ) : (
            <>
              <AnswerPanel data={data} onDone={reload} />
              <RefundPanel data={data} onDone={reload} />
            </>
          )}
        </div>
      </div>
    </>
  )
}

/** The Hoja as filed: every Anexo I section, in the copy's words. */
function HojaSheet({ data }: { data: HojaOpen }) {
  const h = data.hoja
  const typeLabel = h.handledAs === 'queja' ? 'Queja' : 'Reclamo'
  return (
    <Panel aria-label={`Hoja ${h.number}`} className="min-w-0">
      <div className="flex items-center justify-between gap-3">
        <h3 className="whitespace-nowrap font-serif text-[22px] font-normal leading-7 text-ink">Hoja {h.number}</h3>
        <span className="rounded-full bg-surface-muted px-2.5 py-1 font-sans text-xs font-medium uppercase tracking-[0.6px] text-ink">{typeLabel}</span>
      </div>
      <Rows rows={data.header} className="mt-3" />
      {data.sections.map((s) => (
        <div key={s.key} className="mt-5">
          <Label as="h4" className="text-[13px] text-green-d">{s.title}</Label>
          <Rows rows={s.rows} className="mt-1.5" />
        </div>
      ))}
    </Panel>
  )
}

function Rows({ rows, className = '' }: { rows: [string, string][]; className?: string }) {
  return (
    <dl className={`divide-y divide-border border-y border-border ${className}`}>
      {rows.map(([k, v]) => (
        <div key={k} className="grid grid-cols-1 gap-0.5 py-2 sm:grid-cols-[150px_minmax(0,1fr)] sm:gap-3">
          <dt className="text-[13px] leading-5 text-ink-secondary">{k}</dt>
          <dd className="whitespace-pre-line break-words text-[14.5px] leading-5 text-ink">{v}</dd>
        </div>
      ))}
    </dl>
  )
}

// ─── The team refund ────────────────────────────────────────────────────────

function RefundPanel({ data, onDone }: { data: HojaOpen; onDone: () => Promise<void> }) {
  const h = data.hoja
  const toast = useToast()
  const [target, setTarget] = useState<{ paymentId: string; label: string; detail: string } | null>(null)
  const [reason, setReason] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [code, setCode] = useState('')
  const reasonId = useId()

  const ask = (paymentId: string, label: string, detail: string) => {
    setTarget({ paymentId, label, detail })
    setReason('')
    setError(null)
  }

  const run = async () => {
    if (!target) return
    if (!reason.trim()) { setError('Escribe el motivo del reembolso.'); return }
    setSaving(true)
    setError(null)
    try {
      const out = await libroApi.refund({ number: h.number, paymentId: target.paymentId, reason: reason.trim() })
      if (out.status === 'refunded') {
        setTarget(null)
        toast.show({ kind: 'done', message: `Reembolsamos ${money(out.amount, out.currency) || 'el pago'}.` })
        await onDone()
      } else {
        setError(out.refusal.message)
      }
    } catch (err) {
      setError(err instanceof LibroError ? err.message : 'No pudimos hacer el reembolso. Intenta de nuevo.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Panel>
      <Label as="h3">Devolver un pago</Label>
      <p className="mt-1 text-[14.5px] leading-5 text-ink-secondary">
        Si el reclamo es por un pago, devuélvelo aquí: el pago completo, sin importar cuándo se hizo. Es aparte del reembolso que el dueño pide en Pagos.
      </p>

      {h.refunds.length > 0 && (
        <ul className="mt-3 flex flex-col gap-1.5">
          {h.refunds.map((r) => (
            <li key={r.paymentId ?? ''} className="flex items-start gap-2 text-[14.5px] leading-5 text-green-d">
              <span aria-hidden="true" className="mt-1.5 size-2 shrink-0 rounded-full bg-secondary" />
              Reembolso de {money(r.amount, r.currency)} hecho el {limaWhen(r.refundedAtMs)}
            </li>
          ))}
        </ul>
      )}

      <div role="group" aria-label="Pagos de esta persona" className="mt-4">
        <Label>Pagos de esta persona</Label>
        {data.payerFound === false ? (
          <p className="mt-2 text-[14.5px] leading-5 text-ink-secondary">No hay una cuenta con el correo de la hoja. Si sabes qué pago es, escribe su código.</p>
        ) : data.payerFound === null ? (
          <p className="mt-2 text-[14.5px] leading-5 text-ink-secondary">No pudimos buscar sus pagos. Si sabes qué pago es, escribe su código.</p>
        ) : data.payments.length === 0 ? (
          <p className="mt-2 text-[14.5px] leading-5 text-ink-secondary">Su cuenta no tiene pagos de destacado.</p>
        ) : (
          <ul className="mt-1 divide-y divide-border">
            {data.payments.map((pay) => <PaymentRow key={pay.paymentId} pay={pay} number={h.number} onRefund={ask} />)}
          </ul>
        )}
      </div>

      <form
        className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-end"
        onSubmit={(e) => {
          e.preventDefault()
          const id = code.trim()
          if (!id) return
          const known = data.payments.find((pay) => pay.paymentId === id)
          if (known) {
            const amount = money(known.amount, known.currency)
            ask(id, amount, `${amount} · ${known.description ?? 'Destacado'}${known.createdAtMs ? `, pagado el ${shortDay(limaDay(known.createdAtMs))}` : ''}.`)
          } else {
            ask(id, '', `El pago con código ${id}: lo buscamos al reembolsar; si no existe o no es un destacado, no se devuelve nada.`)
          }
        }}
      >
        <TextField label="Código del pago" value={code} onChange={(e) => setCode(e.target.value)} placeholder="De Pagos o de Stripe" fieldClassName="sm:flex-1" />
        <Button type="submit" variant="outline" disabled={!code.trim()} className="sm:mb-0.5">Reembolsar</Button>
      </form>

      <ConfirmDialog
        open={!!target}
        title="¿Devolver este pago?"
        body={`${target?.detail ?? ''} Se devuelve completo a la tarjeta con la que pagó y queda anotado en la hoja. No se puede deshacer.`}
        tone="main"
        confirmLabel={target?.label ? `Reembolsar ${target.label}` : 'Reembolsar'}
        saving={saving}
        error={error}
        onConfirm={() => void run()}
        onCancel={() => setTarget(null)}
        extra={(
          <div className="mt-1 flex flex-col gap-1.5">
            <label htmlFor={reasonId} className="font-sans text-sm font-medium uppercase tracking-[0.6px] text-ink-secondary">Motivo</label>
            <textarea
              id={reasonId}
              value={reason}
              maxLength={500}
              rows={3}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Por qué se devuelve"
              className={`w-full resize-y rounded-chip bg-white px-3.5 py-3 font-sans text-base text-ink outline-none inset-ring-1 inset-ring-separator placeholder:text-ink-tertiary ${FIELD_FOCUS}`}
            />
          </div>
        )}
      />
    </Panel>
  )
}

const PAYMENT_STATUS: Record<string, string> = {
  completed: 'Cobrado',
  refunded: 'Reembolsado',
  pending: 'Sin terminar',
  failed: 'Falló',
  canceled: 'Cancelado',
  expired: 'Vencido',
}

function PaymentRow({ pay, number, onRefund }: { pay: PaymentCandidate; number: string; onRefund: (id: string, label: string, detail: string) => void }) {
  const amount = money(pay.amount, pay.currency)
  const canRefund = pay.status === 'completed' && !pay.partiallyRefunded
  const status = pay.status === 'refunded' && pay.libroHoja === number
    ? 'Reembolsado desde esta hoja'
    : pay.partiallyRefunded ? 'Reembolsado en parte (termínalo en Stripe)' : PAYMENT_STATUS[pay.status ?? ''] ?? pay.status ?? ''
  return (
    <li className="flex items-center gap-3 py-2.5">
      <div className="min-w-0 flex-1">
        <p className="text-[15px] font-medium leading-5 text-ink">
          {amount} · {pay.createdAtMs ? shortDay(limaDay(pay.createdAtMs)) : ''}
        </p>
        <p className="truncate text-[13px] leading-[18px] text-ink-secondary">
          {[pay.description, status].filter(Boolean).join(' · ')}
        </p>
      </div>
      {canRefund && (
        <Button
          variant="outline"
          size="sm"
          onClick={() => onRefund(pay.paymentId, amount, `${amount} · ${pay.description ?? 'Destacado'}${pay.createdAtMs ? `, pagado el ${shortDay(limaDay(pay.createdAtMs))}` : ''}.`)}
        >
          Reembolsar
        </Button>
      )}
    </li>
  )
}

// ─── The written answer ─────────────────────────────────────────────────────

function AnswerPanel({ data, onDone }: { data: HojaOpen; onDone: () => Promise<void> }) {
  const h = data.hoja
  const toast = useToast()
  const [text, setText] = useState('')
  const [asReclamo, setAsReclamo] = useState(false)
  const today = limaDay(Date.now())
  const [letterDay, setLetterDay] = useState('')
  const [confirm, setConfirm] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const textId = useId()

  const byLetter = h.replyBy === 'letter' || h.replyBy === 'both'
  const letterOnly = h.replyBy === 'letter'
  const isQueja = h.handledAs === 'queja'
  const first = (h.consumer.name ?? '').split(/\s+/)[0] || 'la persona'

  const send = async () => {
    setSaving(true)
    setError(null)
    try {
      const input: Parameters<typeof libroApi.answer>[0] = { number: h.number, text, version: h.version }
      if (isQueja && asReclamo) input.handledAs = 'reclamo'
      if (byLetter) input.communicatedAtMs = Math.min(Date.parse(`${letterDay}T12:00:00-05:00`), Date.now())
      const out = await libroApi.answer(input)
      setConfirm(false)
      if (out.status === 'answered') {
        toast.show({ kind: 'done', message: letterOnly ? 'Respuesta guardada.' : `Respuesta enviada a ${first}.` })
        await onDone()
      } else {
        setError(out.refusal.message)
      }
    } catch (err) {
      setConfirm(false)
      setError(err instanceof LibroError ? err.message : 'No pudimos guardar la respuesta. Tu texto sigue aquí; intenta de nuevo.')
    } finally {
      setSaving(false)
    }
  }

  const to = h.replyBy === 'letter'
    ? { icon: MapPin, line: `Por carta a ${h.consumer.address ?? 'su domicilio'}, como eligió` }
    : h.replyBy === 'both'
      ? { icon: Mail, line: `A ${h.consumer.email}, y por carta a ${h.consumer.address ?? 'su domicilio'}, como eligió` }
      : { icon: Mail, line: `A ${h.consumer.email}, como eligió` }
  const ToIcon = to.icon

  return (
    <Panel>
      <h3 className="font-serif text-[22px] font-normal leading-7 text-ink"><label htmlFor={textId}>Respuesta por escrito</label></h3>
      <textarea
        id={textId}
        value={text}
        rows={10}
        maxLength={10000}
        onChange={(e) => setText(e.target.value)}
        placeholder={`Hola ${first}: revisamos tu ${isQueja ? 'queja' : 'reclamo'}…`}
        className={`mt-2 w-full resize-y rounded-chip bg-white px-4 py-3 font-sans text-[15px] leading-[22px] text-ink outline-none inset-ring-1 inset-ring-separator placeholder:text-ink-tertiary ${FIELD_FOCUS}`}
      />
      <p className="mt-1.5 text-[13px] leading-[18px] text-ink-secondary">
        Di qué encontraste y qué hiciste. Si no está de acuerdo, puede acudir al Indecopi: {byLetter ? 'la respuesta' : 'el correo'} ya lo dice.
      </p>

      {isQueja && (
        <div className="mt-3">
          <Checkbox label="Atender como reclamo" checked={asReclamo} onChange={setAsReclamo} />
          <p className="ml-1 mt-0.5 text-[13px] leading-[18px] text-ink-secondary">Si la queja es por un producto o un servicio, se responde como reclamo. Su marca «queja» queda en la hoja.</p>
        </div>
      )}

      {byLetter && (
        <TextField
          label="Día en que se envió la carta"
          type="date"
          lang="es-PE"
          required
          hint={letterDay ? longDay(letterDay) : undefined}
          value={letterDay}
          min={h.filedDate}
          max={today}
          onChange={(e) => setLetterDay(e.target.value)}
          fieldClassName="mt-4 max-w-[260px]"
        />
      )}

      <p className="mt-4 flex items-start gap-2 text-[14px] leading-5 text-ink-secondary">
        <ToIcon aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={2} />
        <span className="min-w-0 break-words">{to.line}</span>
      </p>

      {error && (
        <p role="alert" className="mt-3 flex items-start gap-1.5 text-[15px] leading-5 text-error-strong">
          <AlertCircle aria-hidden="true" className="mt-0.5 h-[17px] w-[17px] shrink-0 text-error" />{error}
        </p>
      )}

      <Button variant="main" className="mt-4 w-full" disabled={!text.trim() || (byLetter && !letterDay)} onClick={() => { setError(null); setConfirm(true) }}>
        {letterOnly ? 'Guardar respuesta' : 'Enviar respuesta'}
      </Button>

      <ConfirmDialog
        open={confirm}
        title={letterOnly ? '¿Guardar la respuesta?' : '¿Enviar la respuesta?'}
        body={letterOnly
          ? `Queda guardada en la hoja con la fecha de la carta, ${shortDay(letterDay)}. Después no se puede cambiar.`
          : byLetter
            ? `Se envía a ${h.consumer.email} y queda guardada en la hoja con la fecha de la carta, ${shortDay(letterDay)}. Después no se puede cambiar.`
            : `Se envía a ${h.consumer.email} y queda guardada en la hoja. Después no se puede cambiar.`}
        tone="main"
        confirmLabel={letterOnly ? 'Guardar' : 'Enviar'}
        saving={saving}
        onConfirm={() => void send()}
        onCancel={() => setConfirm(false)}
      />
    </Panel>
  )
}

// ─── Respondida y guardada ──────────────────────────────────────────────────

function SentAnswer({ data }: { data: HojaOpen }) {
  const h = data.hoja
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const pdf = async () => {
    setBusy(true)
    try {
      const out = await libroApi.exportOne(h.number)
      if (out.status === 'ok') downloadPdf(out.filename, out.pdfBase64)
    } catch (err) {
      toast.show({ kind: 'error', message: err instanceof LibroError ? err.message : 'No pudimos preparar el PDF.' })
    } finally {
      setBusy(false)
    }
  }
  return (
    <Panel>
      <h3 className="font-serif text-[22px] font-normal leading-7 text-ink">{h.replyBy === 'letter' ? 'Respuesta guardada' : 'Respuesta enviada'}</h3>
      <p className="mt-1 text-[15px] leading-[22px] text-ink-secondary">
        El texto está en la sección 4 de la hoja.
      </p>
      <Button variant="outline" size="sm" className="mt-4" isLoading={busy} onClick={() => void pdf()}>
        <FileText aria-hidden="true" className="h-[17px] w-[17px]" strokeWidth={2} />
        Hoja con respuesta (PDF)
      </Button>
    </Panel>
  )
}

function History({ data }: { data: HojaOpen }) {
  const h = data.hoja
  const a = h.answer!
  const via = a.channel === 'letter' ? 'por carta' : a.channel === 'both' ? 'por correo y por carta' : 'por correo'
  const items: { at: number; text: string }[] = []
  if (h.filedAtMs) items.push({ at: h.filedAtMs, text: h.consumer.email ? `Llegó. Copia enviada a ${h.consumer.email}` : 'Llegó, sin correo: se imprime para enviarla' })
  for (const r of h.refunds) if (r.refundedAtMs) items.push({ at: r.refundedAtMs, text: `Reembolso de ${money(r.amount, r.currency)}` })
  const sentAt = a.communicatedAtMs ?? a.answeredAtMs
  if (sentAt) items.push({ at: sentAt, text: `Respuesta enviada ${via}` })
  items.sort((x, y) => x.at - y.at)
  const keepUntil = h.retainUntilMs ? longDay(limaDay(h.retainUntilMs)) : ''
  return (
    <Panel>
      <h3 className="font-serif text-[22px] font-normal leading-7 text-ink">Historia</h3>
      <ul aria-label="Historia" className="mt-2 divide-y divide-border">
        {items.map((it, i) => (
          <li key={i} className="grid grid-cols-[8px_minmax(0,1fr)] items-baseline gap-x-3 py-2.5 sm:grid-cols-[8px_110px_minmax(0,1fr)]">
            <span aria-hidden="true" className="size-2 self-center rounded-full bg-secondary" />
            <span className="text-[13px] leading-5 text-ink-secondary">{limaWhen(it.at)}</span>
            <span className="col-start-2 break-words text-[14.5px] leading-5 text-ink sm:col-start-3">{it.text}</span>
          </li>
        ))}
      </ul>
      {keepUntil && (
        <p className="mt-4 flex items-start gap-2.5 rounded-[14px] bg-surface-muted px-3.5 py-3 text-[14.5px] leading-5 text-ink-secondary">
          <Archive aria-hidden="true" className="mt-0.5 h-[18px] w-[18px] shrink-0" strokeWidth={2} />
          Se guarda hasta el {keepUntil}.
        </p>
      )}
    </Panel>
  )
}
