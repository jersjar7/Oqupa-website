// PLN-01 — «Lugares de tu plan» (concept F70 w-seats-add, F71 w-seats-less, F72 w-seats-min; Web PDF pp. 384–386). Each place
// is an asesor who attends. Every amount is the server's preview (manageNegocioSeats asks Stripe): the part for the new
// number of places, the prorated part of the next bill, the date. The only thing added up here is the two lines of the box
// (Negocio's part for the new places + la asistente's part), both of them the server's. Fewer places start at the next charge.
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Info, Minus, Plus } from 'lucide-react'
import { Button } from '@/app/components/ui'
import DialogActions from '@/app/components/ui/DialogActions'
import ErrorLine from '@/app/components/ui/ErrorLine'
import Modal from '@/app/components/ui/Modal'
import { formatApproxSoles, useFxRate } from '@/lib/fxRate'
import { MAX_SEATS, usdText } from '@/app/features/negocioActivar/price'
import { newSeatRequestId, previewSeats, setSeats, type SeatsPreview } from './negocioSeatsService'
import { daysLeft, firstNames, floorNotice, longDate, placesSubtitle, planRefusal, seatsButton } from './planWords'

export interface SeatsInfo { seats: number; used: number; held: number; free: number }

type Preview = { state: 'loading' } | { state: 'ok'; data: SeatsPreview } | { state: 'refused'; message: string }

export default function SeatsDialog({ inmId, places, minimum, holderNames, asistenteCents, onClose, onChanged }: {
  inmId: string
  places: SeatsInfo
  minimum: number
  holderNames: string[]
  asistenteCents: number | null
  onClose: () => void
  onChanged: () => void
}) {
  const fx = useFxRate()
  const soles = (cents: number) => formatApproxSoles(cents, fx?.usdToPen)
  const [target, setTarget] = useState(() => Math.min(MAX_SEATS, places.seats + 1))
  const [floorHit, setFloorHit] = useState(false)
  const [preview, setPreview] = useState<Preview>({ state: 'loading' })
  const [failure, setFailure] = useState<string | null>(null)
  const [sending, setSending] = useState(false)
  const busy = useRef(false)
  const requestId = useRef<string | null>(null)

  // The server's preview for this number, asked again at each change. A late answer to an old number is dropped.
  useEffect(() => {
    let live = true
    setPreview({ state: 'loading' })
    void previewSeats({ inmId, seats: target }).then((out) => {
      if (!live) return
      setPreview(out.ok ? { state: 'ok', data: out.data } : { state: 'refused', message: planRefusal(out.reason) })
    })
    return () => { live = false }
  }, [inmId, target])

  const change = (to: number) => { requestId.current = null; setFailure(null); setTarget(to) }
  const atFloor = target <= minimum
  const less = () => {
    if (atFloor) { setFloorHit(true); return }
    change(target - 1)
  }
  const more = () => { setFloorHit(false); if (target < MAX_SEATS) change(target + 1) }

  const data = preview.state === 'ok' ? preview.data : null
  const total = data ? data.monthlyCents + (asistenteCents ?? 0) : null
  const changing = target !== places.seats
  const canConfirm = !!data && changing && !sending

  const confirm = async () => {
    if (busy.current || !canConfirm) return
    busy.current = true
    setSending(true)
    setFailure(null)
    requestId.current ??= newSeatRequestId()
    const out = await setSeats({ inmId, seats: target, requestId: requestId.current })
    busy.current = false
    setSending(false)
    if (out.ok) { onChanged(); return }
    if (out.reason !== 'error') requestId.current = null // a clean refusal is not retried under the same id
    setFailure(planRefusal(out.reason))
  }

  const stepper = 'flex size-11 shrink-0 items-center justify-center text-secondary focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-secondary aria-disabled:text-ink-tertiary/50'
  const renews = data?.renewsAt ?? null
  const adding = target - places.seats

  return (
    <Modal isOpen onClose={() => { if (!sending) onClose() }} title="Lugares de tu plan" size="md">
      <div className="font-sans text-sm text-ink">
        <p className="-mt-1 text-[13px] text-ink-secondary">{placesSubtitle({ ...places })}</p>

        <div className="mt-4 flex items-center gap-4">
          <div className="flex shrink-0 items-center rounded-xl border border-separator bg-white">
            <button type="button" className={stepper} aria-label="Quitar un lugar" aria-disabled={atFloor ? 'true' : undefined} onClick={less}>
              <Minus aria-hidden="true" className="h-[18px] w-[18px]" strokeWidth={2} />
            </button>
            <input readOnly aria-label="Lugares" inputMode="numeric" value={target} className="w-12 bg-transparent text-center text-base font-medium text-ink outline-none" />
            <button type="button" className={stepper} aria-label="Agregar un lugar" aria-disabled={target >= MAX_SEATS ? 'true' : undefined} onClick={more}>
              <Plus aria-hidden="true" className="h-[18px] w-[18px]" strokeWidth={2} />
            </button>
          </div>
          <p className="min-w-0 text-[15px] leading-[22px] text-ink-secondary">
            lugares · cada lugar es un asesor que atiende.{adding > 0 && places.free > 0 ? ` Ya tienes ${places.free} libre${places.free === 1 ? '' : 's'} para invitar.` : ''}
          </p>
        </div>

        {floorHit && atFloor && (
          <div role="note" className="mt-4 flex items-start gap-2.5 rounded-xl bg-yellow-soft p-3.5 text-[14px] leading-5 text-ink">
            <Info aria-hidden="true" className="mt-0.5 h-[18px] w-[18px] shrink-0" strokeWidth={1.8} />
            <span>
              {floorNotice({ minimum, used: places.used, held: places.held })}{' '}
              <Link to="/app/inmobiliaria/equipo" onClick={onClose} className="-my-2.5 inline-block py-2.5 font-medium text-green-d underline underline-offset-2">Ir a Equipo</Link>
            </span>
          </div>
        )}

        {preview.state === 'loading' && <p role="status" className="mt-4 text-[13px] text-ink-secondary">Calculando…</p>}
        {preview.state === 'refused' && <ErrorLine className="mt-4">{preview.message}</ErrorLine>}

        {data && total !== null && (
          <>
            <div className="mt-4 rounded-2xl bg-surface-muted p-4">
              <div className="flex items-baseline justify-between gap-3 text-[13px] text-ink-secondary">
                <span>Negocio · {target} {target === 1 ? 'lugar' : 'lugares'}</span>
                <span className="font-medium text-ink">{usdText(data.monthlyCents)}</span>
              </div>
              {asistenteCents !== null && (
                <div className="mt-2 flex items-baseline justify-between gap-3 text-[13px] text-ink-secondary">
                  <span>Asistente · {firstNames(holderNames)}</span>
                  <span className="font-medium text-ink">{usdText(asistenteCents)}</span>
                </div>
              )}
              <div className="mt-3 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 border-t border-border pt-3">
                <span className="text-sm font-medium text-ink">{renews ? `Al mes, desde el ${longDate(renews)}` : 'Al mes, desde el próximo cobro'}</span>
                <span className="ml-auto whitespace-nowrap font-serif text-[26px] font-normal leading-8 text-ink">{usdText(total)}</span>
              </div>
              <p className="mt-0.5 text-right text-xs text-ink-secondary">{[soles(total), 'IGV incluido'].filter(Boolean).join(' · ')}</p>
            </div>
            {adding > 0 && (
              <p className="mt-3 text-[14px] leading-5">
                Hoy no pagas nada. {renews ? `El ${longDate(renews)}` : 'En el próximo cobro'}, junto con el mes, se cobran una sola vez {usdText(data.prorationCents)}
                {soles(data.prorationCents) ? ` (${soles(data.prorationCents)})` : ''} por los {renews ? daysLeft(renews, Date.now()) : ''} días que quedan de este mes con {adding === 1 ? 'el lugar nuevo' : 'los lugares nuevos'}.
              </p>
            )}
            {adding < 0 && (
              <p className="mt-3 text-[14px] leading-5">
                {renews ? `Desde el ${longDate(renews)}` : 'Desde el próximo cobro'} pagas el precio nuevo. {adding === -1 ? 'El lugar libre deja' : 'Los lugares libres dejan'} de estar en tu plan.
              </p>
            )}
          </>
        )}

        {failure && <ErrorLine className="mt-3">{failure}</ErrorLine>}
        <DialogActions>
          <Button variant="ghost" className="w-full" onClick={onClose} disabled={sending}>Cancelar</Button>
          <Button variant="main" className="w-full" isLoading={sending} aria-disabled={!canConfirm && !sending ? 'true' : undefined} onClick={() => { void confirm() }}>
            {seatsButton(places.seats, target)}
          </Button>
        </DialogActions>
      </div>
    </Modal>
  )
}
