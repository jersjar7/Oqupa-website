import { FOCUS_RING } from './states'

interface StepHeaderProps {
  /** 1-based. */
  current: number
  total?: number
  title?: string
  /** Steps already done stay clickable (board b-w-progress). */
  onStep?: (step: number) => void
  className?: string
}

/**
 * Where the person is in Publicar (UI-03, board b-w-progress): the title,
 * "Paso N de 4", and one bar per step, green up to the current one. Steps
 * already done are buttons that go back to them; Atrás never loses anything.
 */
export default function StepHeader({ current, total = 4, title = 'Publicar', onStep, className = '' }: StepHeaderProps) {
  const steps = Array.from({ length: total }, (_, i) => i + 1)
  return (
    <div className={`flex w-full flex-col gap-2 ${className}`}>
      <div className="flex items-center justify-between gap-3">
        <span className="font-sans text-base font-medium text-ink">{title}</span>
        {/* The progress for screen readers. The bars below hold buttons, and a
            progressbar may not, so the role sits on the words instead. */}
        <span
          role="progressbar"
          aria-label={`${title}: paso ${current} de ${total}`}
          aria-valuemin={1}
          aria-valuemax={total}
          aria-valuenow={current}
          aria-valuetext={`Paso ${current} de ${total}`}
          className="font-sans text-[15px] leading-5 text-ink-secondary"
        >
          {`Paso ${current} de ${total}`}
        </span>
      </div>
      <div className="flex gap-1.5">
        {steps.map((s) => {
          const on = s <= current
          const bar = `block h-[5px] w-full rounded-[3px] ${on ? 'bg-secondary' : 'bg-surface-strong'}`
          return s < current && onStep ? (
            // A taller hit area around the thin bar, so it can be clicked.
            <button
              key={s}
              type="button"
              data-step={s}
              data-on="true"
              aria-label={`Ir al paso ${s}`}
              onClick={() => onStep(s)}
              className={`flex-1 cursor-pointer rounded-[3px] py-2 -my-2 ${FOCUS_RING}`}
            >
              <span className={bar} />
            </button>
          ) : (
            <span key={s} aria-hidden="true" data-step={s} data-on={on ? 'true' : 'false'} className="flex-1">
              <span className={bar} />
            </span>
          )
        })}
      </div>
    </div>
  )
}
