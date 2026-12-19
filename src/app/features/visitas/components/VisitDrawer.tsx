// ASI-02 — one visit, in a drawer (boards w-ai-visit, w-ai-visit-move,
// w-ai-visit-moving, w-ai-visit-cancel): on a computer a panel at the right
// of the week, on a phone the whole screen. The day and time, 30 minutos and
// the district, the listing, the buyer and who booked it (no phone and no
// WhatsApp button before la asistente, AS-01), the reminder, and — after a
// move or a cancel — the notice left ready with ENVIAR POR WHATSAPP, then
// "Moviendo · esperando a…" until he says the buyer answered. CANCELAR and
// CAMBIAR HORA (the app's words) only while the visit is booked and has not
// started.
//
// COV-02 (`drawn`, webConceptAlign; concept w-visit-handover F32): a visit
// handed over to him and not confirmed shows a soft-green card — a white SIN
// CONFIRMAR label, then who handed it over and until when — and the bottom
// bar is CANCELAR + CONFIRMAR VISITA (no CAMBIAR HORA, no reminders until he
// confirms), as the app (COV-01).
//
// COV-01b (`drawn`): the buyer's number half hidden and a WhatsApp circle to
// that chat, when the server gives the number to the person running the visit
// (`visit.buyerContact`, the reminder's rule); none — the line as before.
import { useEffect, useRef, useState } from 'react'
import { Bell, Building2, CircleHelp, Clock, House, Sparkles, X } from 'lucide-react'
import { Button, Spinner } from '@/app/components/ui'
import { FOCUS_RING } from '@/app/components/ui/states'
import { thumbnail } from '@/lib/imageUrl'
import { WhatsAppGlyph } from '@/app/features/share/WhatsAppGlyph'
import { buyerContact, noticeMessage, type AgendaVisit } from '../visitasService'
import type { VisitNotice } from '../visitNotices'
import {
  COPY, bookedBy, bookedWhen, buyer, drawerTitle, durationLine, factsLine, handoverLine, initial, listingTitle, maskedPhone, movingBadge,
  movingLine, noticeHeading, priceLine, reminderWhen,
} from '../visitasWords'

interface Props {
  visit: AgendaVisit | null
  cancelled: boolean
  /** The notice this browser keeps for the visit, if any. */
  notice: VisitNotice | null
  /** True while a move waits for the buyer. */
  moving: boolean
  remindersOn: boolean
  now: Date
  onClose: () => void
  onMove: () => void
  onCancel: () => void
  onSendNotice: () => void
  onAnswered: () => void
  onSendReminder: () => void
  /** LEAD-06: confirms a visit handed over to him. */
  onConfirm: () => void
  confirming: boolean
  /** COV-02: as drawn (webConceptAlign). */
  drawn?: boolean
}

const LABEL = 'font-sans text-sm font-medium uppercase tracking-[0.6px] text-ink-secondary'

export default function VisitDrawer(props: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const open = props.visit !== null
  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
  }, [open])
  const { onClose } = props
  useEffect(() => {
    const d = ref.current
    if (!d) return
    const onCancel = (e: Event) => { e.preventDefault(); onClose() }
    d.addEventListener('cancel', onCancel)
    return () => d.removeEventListener('cancel', onCancel)
  }, [onClose])

  return (
    <dialog
      ref={ref}
      aria-label={COPY.visit}
      onClick={(e) => { if (e.target === ref.current) onClose() }}
      className="fixed inset-0 m-0 ml-auto h-dvh max-h-none w-full max-w-none border-none bg-white p-0 shadow-float backdrop:bg-ink/25 sm:max-w-[440px]"
    >
      {props.visit && <DrawerBody {...props} visit={props.visit} />}
    </dialog>
  )
}

function Bubble({ text }: { text: string | null }) {
  return (
    <div className="rounded-2xl bg-green-soft p-3">
      <p className="mb-1.5 text-right font-sans text-[12px] font-medium uppercase leading-4 tracking-[0.6px] text-ink-secondary">{COPY.fromYourWhatsApp}</p>
      <div className="rounded-xl bg-white px-3.5 py-3 text-[15px] leading-[22px] text-ink inset-ring-[1.5px] inset-ring-secondary">
        {text ?? <span className="flex justify-center"><Spinner size="sm" /></span>}
      </div>
    </div>
  )
}

function DrawerBody({ visit, cancelled, notice, moving, remindersOn, now, onClose, onMove, onCancel, onSendNotice, onAnswered, onSendReminder, onConfirm, confirming, drawn = false }: Props & { visit: AgendaVisit }) {
  const started = Date.parse(visit.start) <= now.getTime()
  const changeable = !cancelled && !started
  const toConfirm = changeable && visit.handover?.state === 'unconfirmed' ? handoverLine(visit, now) : null
  // Drawn: the handed-over visit waits for his yes before anything else.
  const drawnConfirm = drawn && toConfirm !== null
  const kind = cancelled ? 'cancelled' : 'moved'
  const showNotice = !!notice && notice.kind === kind && (kind === 'moved' || notice.notify !== false) && !started
  // A notice not sent yet, or a move waiting for the buyer: the reminder steps aside.
  const noticeWaiting = (showNotice && notice.state === 'pending') || moving
  // The text, as the server builds it now (never stored): shown in the bubble.
  const [text, setText] = useState<{ for: string; value: string | null; refused: string | null } | null>(null)
  const forKey = `${visit.visitId}:${visit.version}:${kind}`
  useEffect(() => {
    if (!showNotice) return
    let live = true
    void noticeMessage(visit, kind).then((out) => {
      if (!live) return
      setText({ for: forKey, value: out.ok ? out.text : null, refused: out.ok ? null : out.message })
    })
    return () => { live = false }
  }, [showNotice, forKey]) // eslint-disable-line react-hooks/exhaustive-deps
  const shownText = text?.for === forKey ? text : null
  // COV-01b: the buyer's number, asked once per visit while drawn and not cancelled.
  const [phone, setPhone] = useState<{ for: string; digits: string | null } | null>(null)
  const askPhone = drawn && !cancelled
  useEffect(() => {
    if (!askPhone) return
    let live = true
    void buyerContact(visit).then((digits) => { if (live) setPhone({ for: visit.visitId, digits }) })
    return () => { live = false }
  }, [askPhone, visit.visitId]) // eslint-disable-line react-hooks/exhaustive-deps
  const digits = askPhone && phone?.for === visit.visitId ? phone.digits : null
  const masked = digits ? maskedPhone(digits) : null

  const src = visit.listing.photo ? thumbnail(visit.listing.photo) : ''
  const price = priceLine(visit.listing)
  const facts = factsLine(visit.listing)
  const when = bookedWhen(visit, now)

  return (
    <div className="flex h-full flex-col">
      <div className="flex-1 overflow-y-auto px-5 pt-5 pb-6 sm:px-7 sm:pt-6">
        <div className="flex items-center justify-between">
          <span className={LABEL}>{COPY.visit}</span>
          <button type="button" aria-label="Cerrar" onClick={onClose} className={`-mr-2 flex size-11 cursor-pointer items-center justify-center rounded-full text-ink hover:bg-surface-muted ${FOCUS_RING}`}>
            <X aria-hidden="true" className="size-6" />
          </button>
        </div>
        <h2 className={`mt-1 font-serif text-[28px] font-normal leading-9 ${cancelled ? 'text-ink-tertiary line-through decoration-1' : 'text-ink'}`}>{drawerTitle(visit)}</h2>
        <p className="mt-0.5 text-[15px] leading-5 text-ink-secondary">{durationLine(visit)}</p>

        {drawnConfirm ? (
          <div data-testid="handover-card" className="mt-4 rounded-2xl bg-green-soft p-4">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 font-sans text-[12px] font-medium uppercase leading-4 tracking-[0.6px] text-green-d">
              <CircleHelp aria-hidden="true" className="size-3.5" strokeWidth={2.2} />{COPY.unconfirmed}
            </span>
            <p className="mt-3 text-[15.5px] leading-[23px] text-ink">{toConfirm}</p>
          </div>
        ) : (
        <div className="mt-3 flex flex-wrap gap-2">
          {cancelled ? (
            <span className="inline-flex items-center rounded-full bg-surface-muted px-3 py-1.5 font-sans text-[12px] font-medium uppercase leading-4 tracking-[0.6px] text-ink">{COPY.cancelled}</span>
          ) : toConfirm ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-green-soft px-3 py-1.5 font-sans text-[12px] font-medium uppercase leading-4 tracking-[0.6px] text-green-d">
              <CircleHelp aria-hidden="true" className="size-3.5" strokeWidth={2.2} />{COPY.unconfirmed}
            </span>
          ) : moving ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-yellow-soft px-3 py-1.5 font-sans text-[12px] font-medium uppercase leading-4 tracking-[0.6px] text-ink">
              <Clock aria-hidden="true" className="size-3.5" strokeWidth={2.2} />{movingBadge(visit)}
            </span>
          ) : visit.bookedVia === 'asistente' ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-green-soft px-3 py-1.5 font-sans text-[12px] font-medium uppercase leading-4 tracking-[0.6px] text-green-d">
              <Sparkles aria-hidden="true" className="size-3.5" strokeWidth={2.2} />{COPY.legendAsistente}
            </span>
          ) : visit.bookedVia === 'admin' ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-green-soft px-3 py-1.5 font-sans text-[12px] font-medium uppercase leading-4 tracking-[0.6px] text-green-d">
              <Building2 aria-hidden="true" className="size-3.5" strokeWidth={2.2} />{COPY.legendAdmin}
            </span>
          ) : null}
        </div>
        )}

        {/* The listing (public facts only). */}
        <div className="mt-4 flex items-center gap-3 rounded-2xl border border-border bg-white p-3">
          {src ? (
            <img src={src} alt="" decoding="async" className="size-16 shrink-0 rounded-xl bg-surface-muted object-cover" />
          ) : (
            <span aria-hidden="true" className="flex size-16 shrink-0 items-center justify-center rounded-xl bg-surface-muted text-ink-tertiary">
              <House className="size-6" strokeWidth={1.8} />
            </span>
          )}
          <div className="min-w-0">
            {price && <p className="font-serif text-xl font-normal leading-7 text-secondary">{price}</p>}
            <p className="truncate text-[15px] leading-5 text-ink-secondary">{facts ?? listingTitle(visit)}</p>
            {visit.listing.district && facts && <p className="truncate text-[15px] leading-5 text-ink-secondary">{visit.listing.district}</p>}
          </div>
        </div>

        {/* The buyer: initial, name, who booked and when — or, drawn, the number half hidden and WhatsApp. */}
        <div className="mt-3 flex items-center gap-3 px-1 py-2">
          <span aria-hidden="true" className="flex size-11 shrink-0 items-center justify-center rounded-full bg-surface-muted font-sans text-[17px] font-medium text-ink">{initial(visit)}</span>
          <div className="min-w-0 flex-1">
            <p className="truncate font-sans text-[16px] font-medium leading-6 text-ink">{buyer(visit)}</p>
            <p className="text-[14px] leading-5 text-ink-secondary">{masked ?? (when ? `${bookedBy(visit)} · ${when}` : bookedBy(visit))}</p>
          </div>
          {masked && digits && (
            <a
              href={`https://wa.me/${digits}`}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={COPY.buyerWhatsApp}
              className={`flex size-11 shrink-0 items-center justify-center rounded-full bg-white text-secondary shadow-light hover:bg-green-soft ${FOCUS_RING}`}
            >
              <WhatsAppGlyph size={20} />
            </a>
          )}
        </div>

        {toConfirm && !drawnConfirm && (
          <section className="mt-5" aria-label={COPY.unconfirmed}>
            <p className="text-[15px] leading-[22px] text-ink">{toConfirm}</p>
            <Button variant="main" className="mt-3 w-full" disabled={confirming} onClick={onConfirm}>{COPY.confirmVisit}</Button>
          </section>
        )}

        {showNotice && notice.state === 'pending' && (
          <section className="mt-5" aria-label={noticeHeading(visit)}>
            <h3 className={`${LABEL} mb-2`}>{noticeHeading(visit)}</h3>
            {shownText?.refused ? (
              <p role="alert" className="text-[15px] leading-5 text-error-strong">{shownText.refused}</p>
            ) : (
              <>
                <Bubble text={shownText?.value ?? null} />
                {/* Ready once the text is shown: the person sends what he has read. */}
                <Button variant="main" className="mt-3 w-full" disabled={!shownText?.value} onClick={onSendNotice}>
                  <WhatsAppGlyph size={19} />Enviar por WhatsApp
                </Button>
                <p className="mt-2 text-[14px] leading-5 text-ink-secondary">{COPY.whatsAppOpens}</p>
              </>
            )}
          </section>
        )}

        {showNotice && notice.state === 'sent' && (
          <section className="mt-5" aria-label={COPY.sentTo}>
            <h3 className={`${LABEL} mb-2`}>{COPY.sentTo}</h3>
            {shownText?.value && <Bubble text={shownText.value} />}
            {moving && <p className="mt-3 text-[15px] leading-[22px] text-ink">{movingLine(visit, now)}</p>}
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {moving && <Button variant="main" size="sm" onClick={onAnswered}>{COPY.answered}</Button>}
              <Button variant="ghost" size="sm" className="-ml-2" onClick={onSendNotice}><WhatsAppGlyph size={17} />{COPY.openAgain}</Button>
            </div>
          </section>
        )}

        {remindersOn && changeable && !noticeWaiting && !drawnConfirm && (
          <section className="mt-5" aria-label={COPY.reminders}>
            <h3 className={`${LABEL} mb-2`}>{COPY.reminders}</h3>
            <div className="flex items-center gap-3 rounded-2xl border border-border bg-white px-3.5 py-3">
              <Bell aria-hidden="true" className="size-5 shrink-0 text-secondary" strokeWidth={1.9} />
              <div className="min-w-0 flex-1">
                {visit.reminderSentAt ? (
                  <>
                    <p className="text-[15px] font-medium leading-5 text-ink">{reminderWhen(visit.reminderSentAt, now)}</p>
                    <p className="text-[14px] leading-5 text-ink-secondary">{COPY.reminderSent}</p>
                  </>
                ) : visit.reminderAt ? (
                  <>
                    <p className="text-[15px] font-medium leading-5 text-ink">{reminderWhen(visit.reminderAt, now)}</p>
                    <p className="text-[14px] leading-5 text-ink-secondary">{COPY.reminderPending}</p>
                  </>
                ) : (
                  <p className="text-[14px] leading-5 text-ink-secondary">{COPY.reminderNone}</p>
                )}
              </div>
              <Button variant="ghost" size="sm" className="shrink-0" onClick={onSendReminder}>{COPY.sendNow}</Button>
            </div>
          </section>
        )}
      </div>

      <div data-testid="drawer-actions" className="flex gap-3 border-t border-border px-5 py-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] sm:px-7">
        {drawnConfirm ? (
          <>
            <Button variant="destructive" className="min-w-0 basis-0 grow-[2] px-3" disabled={confirming} onClick={onCancel}>{COPY.cancel}</Button>
            <Button variant="main" className="min-w-0 basis-0 grow-[3] px-3" disabled={confirming} onClick={onConfirm}>{COPY.confirmVisit}</Button>
          </>
        ) : changeable ? (
          <>
            <Button variant="destructive" className="flex-1" onClick={onCancel}>{COPY.cancel}</Button>
            {/* While a notice waits, ENVIAR POR WHATSAPP is the one filled button. */}
            <Button variant={noticeWaiting ? 'outline' : 'main'} className="flex-1" onClick={onMove}>{COPY.changeTime}</Button>
          </>
        ) : (
          <Button variant="outline" className="flex-1" onClick={onClose}>{COPY.close}</Button>
        )}
      </div>
    </div>
  )
}
