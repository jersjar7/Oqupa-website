import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { InlineSpinner } from './states'

export interface BarDatum {
  /** The day, as people read it: "24 nov". */
  label: string
  value: number
}

interface BarChartProps {
  /** Names the chart: "Veces que se mostró". */
  label: string
  data: BarDatum[]
  loading?: boolean
  /** Too few to show (ADR-058): "Necesitamos más datos". */
  notEnoughData?: boolean
  /** A new period is loading: keep the old bars faded with "Actualizando". */
  updating?: boolean
  height?: number
  /** Space between bars in px; by default it narrows with the number of bars. */
  gap?: number
  /** /components page: a bar drawn hovered or keyboard-focused. */
  demoActive?: number
  demoKeyboard?: boolean
  /** Bars widen to span the whole width (the owner report), instead of stopping at 16 px. */
  fill?: boolean
  /** 'solid': Pacific Green bars, 3:1 or more on white (the owner report); 'soft' (default): pale bars. */
  tone?: 'soft' | 'solid'
  /** What a bar counts, singular and plural (default «vez» / «veces», ADR-054); ASI-15: «visita» / «visitas». */
  unit?: [string, string]
  /** ASI-15: each bar's number above it and its day below, readable without hover (a few bars only). */
  labelled?: boolean
}

const TIMES: [string, string] = ['vez', 'veces']
const countIn = (unit: [string, string]) => (n: number) => `${n.toLocaleString('en-US')} ${n === 1 ? unit[0] : unit[1]}`

/**
 * The bar charts in Números and Analítica (UI-03, board b-w-chart). The
 * tooltip says the day and the plain count ("6 veces", ADR-054) and shows on
 * hover and on keyboard focus, never on a timer. The active bar darkens; the
 * others stay light. ← → move day by day.
 */
export default function BarChart({
  label, data, loading = false, notEnoughData = false, updating = false, height = 108, gap: gapProp, demoActive, demoKeyboard = false, fill = false, tone = 'soft', unit = TIMES, labelled = false,
}: BarChartProps) {
  const count = countIn(unit)
  const sayBar = (d: BarDatum) => `${d.label} · ${count(d.value)}`
  const tipId = useId()
  const [active, setActive] = useState<number | null>(null)
  const [keyboard, setKeyboard] = useState(false)
  // Focus that came from a click is not keyboard focus: no ring, no tooltip.
  const pointer = useRef(false)
  const groupRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const tipRef = useRef<HTMLDivElement>(null)
  // Where the tooltip sits: centred over its bar, then pushed back inside the
  // chart's width, measured (null until measured, drawn invisible).
  const [tipLeft, setTipLeft] = useState<number | null>(null)
  const shown = active ?? demoActive ?? null
  const kbd = keyboard || (active === null && demoKeyboard)
  const max = Math.max(1, ...data.map((d) => d.value))

  const shownForTip = active ?? demoActive ?? null
  useLayoutEffect(() => {
    if (shownForTip === null) { setTipLeft(null); return }
    const place = () => {
      const group = groupRef.current
      const bar = listRef.current?.children[shownForTip] as HTMLElement | undefined
      const tip = tipRef.current
      if (!group || !bar || !tip) return
      const centre = bar.offsetLeft + bar.offsetWidth / 2
      const max = Math.max(0, group.clientWidth - tip.offsetWidth)
      setTipLeft(Math.min(max, Math.max(0, centre - tip.offsetWidth / 2)))
    }
    place()
    window.addEventListener('resize', place)
    return () => window.removeEventListener('resize', place)
  }, [shownForTip, data])

  if (notEnoughData) {
    return (
      <div className="flex flex-col items-center justify-center text-center" style={{ minHeight: height + 38 }}>
        <p className="font-sans text-base font-medium text-ink">Necesitamos más datos</p>
        <p className="mt-1 text-[15px] leading-5 text-ink-secondary">Lo mostramos cuando haya suficiente.</p>
      </div>
    )
  }

  if (loading) {
    const shapes = [3, 2, 4, 2, 3, 5, 2, 4, 3, 6, 4, 3]
    return (
      <div role="status" aria-label="Cargando" aria-busy="true" className="pt-[38px]">
        <div data-skeleton="" aria-hidden="true" className="flex items-end gap-2" style={{ height }}>
          {shapes.map((v, i) => (
            <span key={i} className="w-4 rounded-t-[5px] rounded-b-[2px] bg-surface-strong" style={{ height: v * 11 + 18 }} />
          ))}
        </div>
      </div>
    )
  }

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight' && e.key !== 'Home' && e.key !== 'End') {
      if (e.key === 'Escape') setActive(null)
      return
    }
    e.preventDefault()
    setKeyboard(true)
    const cur = shown ?? data.length - 1
    const next =
      e.key === 'Home' ? 0 : e.key === 'End' ? data.length - 1 : Math.min(data.length - 1, Math.max(0, cur + (e.key === 'ArrowRight' ? 1 : -1)))
    setActive(next)
  }

  // Bars are 16 px with 8 px gaps, and narrow (to 2 px, 1 px gaps) when a
  // long period (30 / 90 days) would not fit the width.
  const gap = gapProp ?? (data.length > 60 ? 1 : data.length > 30 ? 2 : 8)
  return (
    <div
      ref={groupRef}
      role="group"
      aria-label={label}
      tabIndex={0}
      onPointerDown={() => { pointer.current = true }}
      onMouseDown={() => { pointer.current = true }}
      // Focus from a press lands before the press ends; a press that did not
      // focus the chart must not mark the next (keyboard) focus as a click.
      onPointerUp={() => { pointer.current = false }}
      onMouseUp={() => { pointer.current = false }}
      onFocus={() => {
        if (pointer.current) { pointer.current = false; return }
        setKeyboard(true)
        setActive((a) => a ?? data.length - 1)
      }}
      onBlur={() => { setKeyboard(false); setActive(null) }}
      onKeyDown={onKeyDown}
      className="relative w-full min-w-0 rounded-[8px] pt-[38px] outline-none focus-visible:inset-ring-0"
    >
      {shown !== null && data[shown] && (
        <div
          id={tipId}
          role="tooltip"
          ref={tipRef}
          className="pointer-events-none absolute top-[-6px] z-10 whitespace-nowrap rounded-[10px] bg-ink px-2.5 py-1.5 text-[15px] leading-5 text-white"
          style={{ left: tipLeft ?? 0, visibility: tipLeft === null ? 'hidden' : undefined }}
        >
          {data[shown].label} · <b className="font-bold">{count(data[shown].value)}</b>
        </div>
      )}
      <ul
        ref={listRef}
        data-bars=""
        aria-describedby={shown !== null ? tipId : undefined}
        className={`flex min-w-0 items-end transition-opacity ${updating ? 'opacity-70' : ''}`}
        style={{ height, gap }}
      >
        {data.map((d, i) => {
          const on = i === shown
          return (
            <li
              key={`${d.label}-${i}`}
              aria-label={sayBar(d)}
              data-active={on ? 'true' : 'false'}
              onMouseEnter={() => { setKeyboard(false); setActive(i) }}
              onMouseLeave={() => setActive(null)}
              className={`relative min-w-[2px] ${fill ? '' : 'max-w-4'} flex-[1_1_0] cursor-default rounded-t-[5px] rounded-b-[2px] transition-colors ${
                on ? (tone === 'solid' ? 'bg-ink' : 'bg-green-d') : tone === 'solid' ? 'bg-secondary' : 'bg-green-soft2'
              } ${on && kbd ? 'ring-2 ring-secondary ring-offset-3 ring-offset-white' : ''}`}
              style={{ height: Math.max(3, Math.round((d.value / max) * height)) }}
            >
              {labelled && (
                <span aria-hidden="true" className="absolute bottom-full left-1/2 mb-1 -translate-x-1/2 font-sans text-[14px] font-medium leading-5 text-ink">
                  {d.value}
                </span>
              )}
            </li>
          )
        })}
      </ul>
      {labelled && (
        <div aria-hidden="true" className="mt-2 flex min-w-0" style={{ gap }}>
          {data.map((d, i) => (
            <span key={`${d.label}-${i}`} className={`min-w-0 ${fill ? '' : 'max-w-4'} flex-[1_1_0] whitespace-nowrap text-center font-sans text-[13px] leading-4 text-ink-secondary`}>
              {d.label}
            </span>
          ))}
        </div>
      )}
      {updating && (
        <p role="status" className="mt-2.5 flex items-center gap-2 text-[15px] leading-5 text-ink-secondary">
          <InlineSpinner size={16} className="text-secondary" />Actualizando
        </p>
      )}
    </div>
  )
}
