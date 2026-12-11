import { useId } from 'react'
import Button from './Button'
import { FOCUS_RING, type DemoState } from './states'

export type OpportunityState = 'new' | 'sent' | 'chosen' | 'closed'

/** The state line under each opportunity, with its dot. Closed is grey — never red. */
export const OPPORTUNITY_STATE: Record<Exclude<OpportunityState, 'chosen'>, { line: string; dot: string }> & {
  chosen: { dot: string }
} = {
  new: { line: 'Nadie ofreció todavía', dot: 'bg-secondary' },
  sent: { line: 'Esperando al dueño', dot: 'bg-accent' },
  chosen: { dot: 'bg-secondary' },
  closed: { line: 'Eligió a otro asesor', dot: 'bg-ink-secondary' },
}

interface OpportunityItemProps {
  photoUrl?: string
  /** "Quiere vender", "Quiere alquilar". */
  kicker: string
  price: string
  /** "Casa · Castilla" */
  place: string
  state: OpportunityState
  /** Shown only once the owner chose this agency. */
  ownerName?: string
  /** Open on the right. */
  selected?: boolean
  onOpen: () => void
  demo?: Extract<DemoState, 'hover' | 'focus'>
  className?: string
}

/**
 * One owner asking for an asesor, as an agency sees it in Negocio (UI-03b,
 * board b-w-opportunity). Clicking opens it on the right with a green
 * outline. The owner's name shows only after they choose.
 */
export function OpportunityItem({
  photoUrl, kicker, price, place, state, ownerName, selected = false, onOpen, demo, className = '',
}: OpportunityItemProps) {
  const dot = OPPORTUNITY_STATE[state].dot
  return (
    <button
      type="button"
      aria-current={selected ? 'true' : undefined}
      data-demo={demo}
      onClick={onOpen}
      className={`flex w-full max-w-[340px] cursor-pointer items-start gap-3 rounded-[16px] bg-white px-3 py-2.5 text-left shadow-card transition-[transform,box-shadow] duration-150 motion-reduce:transition-none ${
        selected ? 'inset-ring-2 inset-ring-secondary' : 'inset-ring-1 inset-ring-border/70 hover:-translate-y-0.5 hover:shadow-float data-[demo=hover]:-translate-y-0.5 data-[demo=hover]:shadow-float'
      } ${state === 'closed' ? 'opacity-75' : ''} ${FOCUS_RING} ${className}`}
    >
      {photoUrl
        ? <img src={photoUrl} alt="" className="h-16 w-[76px] shrink-0 rounded-[10px] object-cover" />
        : <span aria-hidden="true" className="h-16 w-[76px] shrink-0 rounded-[10px] bg-surface-strong" />}
      <span className="min-w-0 flex-1">
        <span className="block font-sans text-[13.5px] font-medium uppercase leading-[17px] tracking-[0.6px] text-ink-secondary">{kicker}</span>
        <span className="block font-sans text-base font-medium text-secondary">{price}</span>
        <span className="block text-[15px] leading-5 text-ink-secondary">{place}</span>
        <span className="mt-0.5 flex items-center gap-1.5 text-[15px] leading-5 text-ink">
          <span aria-hidden="true" className={`size-2 shrink-0 rounded-full ${dot}`} />
          {state === 'chosen' ? <b className="font-bold">{ownerName ? `${ownerName} te eligió` : 'Te eligió'}</b> : <span>{OPPORTUNITY_STATE[state].line}</span>}
        </span>
      </span>
    </button>
  )
}

interface OpportunityMessageProps {
  value: string
  onChange: (text: string) => void
  onSend: () => void
  sending?: boolean
  /** At the monthly limit: "Sol del Norte usó sus 5 de este mes". */
  limitReason?: string
  /** "¿Necesitas más? Escríbenos" — opens a message to Oqupa. */
  onAskMore?: () => void
  className?: string
}

/**
 * The message to the owner. Empty: Enviar muted with "Escribe un mensaje".
 * Sending: busy, the text kept. At the monthly limit the box and button go
 * muted, the reason replaces the hint, and "¿Necesitas más? Escríbenos" shows.
 */
export function OpportunityMessage({
  value, onChange, onSend, sending = false, limitReason, onAskMore, className = '',
}: OpportunityMessageProps) {
  const id = useId()
  const limited = !!limitReason
  const empty = value.trim() === ''
  // The reason sits right-aligned under Enviar (the limit replaces the hint).
  const hint = limited ? limitReason : empty ? 'Escribe un mensaje' : null
  const hintId = `${id}-hint`
  return (
    <div className={`flex w-full max-w-[340px] flex-col items-end gap-2 ${className}`}>
      <label htmlFor={id} className="sr-only">Mensaje para el dueño</label>
      <textarea
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        readOnly={sending}
        disabled={limited}
        placeholder="Cuéntale al dueño por qué puedes ayudar"
        className={`h-[84px] w-full resize-none rounded-[12px] px-3 py-2.5 font-sans text-[15px] leading-5 outline-none placeholder:text-ink-tertiary ${
          limited
            ? 'cursor-not-allowed bg-surface-muted text-ink-tertiary'
            : `bg-white inset-ring-1 inset-ring-separator focus:inset-ring-2 focus:inset-ring-secondary ${sending ? 'text-ink-secondary' : 'text-ink'}`
        }`}
      />
      <Button
        variant="main"
        size="sm"
        isLoading={sending}
        disabled={limited || empty}
        aria-describedby={hint ? hintId : undefined}
        onClick={onSend}
      >
        Enviar
      </Button>
      {hint && <span id={hintId} className="text-right text-[15px] leading-5 text-ink-secondary">{hint}</span>}
      {limited && onAskMore && (
        <button
          type="button"
          onClick={onAskMore}
          className={`cursor-pointer rounded font-sans text-[15px] font-medium text-secondary underline underline-offset-2 ${FOCUS_RING}`}
        >
          ¿Necesitas más? Escríbenos
        </button>
      )}
    </div>
  )
}
