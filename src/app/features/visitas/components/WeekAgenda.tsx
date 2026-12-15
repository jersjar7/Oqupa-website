// ASI-02 — the week (board w-ai-visits): on a computer seven columns, Monday
// to Sunday; on a phone the app's week strip and one day (ASI-01's agenda).
// Hour lines, the open hours as pale green bands, each visit a chip (board
// b-ai-chip): solid green with the sparkle when la asistente booked it, a
// green outline with the person when he did, yellow "Esperando a…" while a
// move waits for the buyer, struck through when cancelled (until the week
// ends), a ring while its drawer is open. The time now is an orange line on
// today. No Google Calendar "Ocupado" blocks (the busy times already hide
// slots, ASI-01).
import { Building2, CircleHelp, Clock, Sparkles, UserRound } from 'lucide-react'
import type { AgendaVisit, VisitHours } from '../visitasService'
import { DAY_KEYS } from '../hoursRanges'
import {
  COPY, addDays, buyer, chipLabel, dayColumnLabel, dayKeyOfIso, dayNumber, dayShort, limaParts, listingTitle,
  bookedBy, todayKey, visitTime, waitingChip,
} from '../visitasWords'
import { FOCUS_RING } from '@/app/components/ui/states'

export type ChipKind = 'mine' | 'asistente' | 'admin' | 'moving' | 'cancelled' | 'unconfirmed'
export interface WeekItem { visit: AgendaVisit; kind: ChipKind }

interface Props {
  monday: string
  items: WeekItem[]
  hours: VisitHours | null
  now: Date
  desktop: boolean
  /** Phone: the day shown. */
  day: string
  onDay: (key: string) => void
  selectedId: string | null
  onOpen: (visitId: string) => void
}

const HOUR_PX = 88
const minutesOf = (hhmm: string): number => {
  const [h, m] = hhmm.split(':').map(Number)
  return (h ?? 0) * 60 + (m ?? 0)
}
const startMin = (v: AgendaVisit): number => {
  const p = limaParts(v.start)
  return p.hh * 60 + p.mm
}
const lengthMin = (v: AgendaVisit): number => Math.max(15, Math.round((Date.parse(v.end) - Date.parse(v.start)) / 60_000))

/** The hours the grid spans: 9:00–19:00, stretched to every band and visit of the week. */
function spanOf(items: WeekItem[], hours: VisitHours | null): [number, number] {
  let from = 9
  let to = 19
  for (const k of DAY_KEYS) {
    for (const r of hours?.weekly[k] ?? []) {
      from = Math.min(from, Math.floor(minutesOf(r.from) / 60))
      to = Math.max(to, Math.ceil(minutesOf(r.to) / 60))
    }
  }
  for (const { visit } of items) {
    const s = startMin(visit)
    from = Math.min(from, Math.floor(s / 60))
    to = Math.max(to, Math.ceil((s + lengthMin(visit)) / 60))
  }
  return [Math.max(0, from), Math.min(24, to)]
}

const CHIP_STYLE: Record<ChipKind, string> = {
  asistente: 'bg-secondary text-white',
  admin: 'bg-white text-ink inset-ring-[1.5px] inset-ring-secondary',
  mine: 'bg-white text-ink inset-ring-[1.5px] inset-ring-secondary',
  moving: 'bg-yellow-soft text-ink outline-[1.5px] outline-dashed -outline-offset-[1.5px] outline-ink-secondary',
  cancelled: 'bg-surface-muted text-ink-tertiary line-through',
  // LEAD-06: handed over to him, waiting for his yes — dashed green, like a draft.
  unconfirmed: 'bg-white text-ink outline-[1.5px] outline-dashed -outline-offset-[1.5px] outline-secondary',
}

function ChipIcon({ kind }: { kind: ChipKind }) {
  const cls = 'size-3 shrink-0'
  if (kind === 'asistente') return <Sparkles aria-hidden="true" className={cls} strokeWidth={2.2} />
  if (kind === 'admin') return <Building2 aria-hidden="true" className={`${cls} text-secondary`} strokeWidth={2.2} />
  if (kind === 'mine') return <UserRound aria-hidden="true" className={`${cls} text-secondary`} strokeWidth={2.2} />
  if (kind === 'moving') return <Clock aria-hidden="true" className={cls} strokeWidth={2.2} />
  if (kind === 'unconfirmed') return <CircleHelp aria-hidden="true" className={`${cls} text-secondary`} strokeWidth={2.2} />
  return null
}

function VisitChip({ item, top, height, selected, onOpen, hoverCard, cardLeft }: { item: WeekItem; top: number; height: number; selected: boolean; onOpen: () => void; hoverCard: boolean; cardLeft: boolean }) {
  const { visit, kind } = item
  return (
    <button
      type="button"
      data-kind={kind}
      aria-label={kind === 'cancelled' ? `${chipLabel(visit)}, cancelada` : kind === 'moving' ? `${chipLabel(visit)}, ${waitingChip(visit).replace(/^E/, 'e')}` : kind === 'unconfirmed' ? `${chipLabel(visit)}, sin confirmar` : chipLabel(visit)}
      aria-current={selected ? 'true' : undefined}
      onClick={onOpen}
      style={{ top, height }}
      className={`group absolute inset-x-1 cursor-pointer rounded-[9px] text-left font-sans transition-shadow hover:z-20 focus-visible:z-20 ${kind === 'cancelled' ? 'z-0' : 'z-10'} ${
        selected ? 'shadow-[0_0_0_2px_var(--color-white),0_0_0_4px_var(--color-green-d)]' : 'hover:shadow-float'
      } ${FOCUS_RING}`}
    >
      <span className={`flex h-full flex-col overflow-hidden rounded-[9px] px-2 py-1 text-[12.5px] leading-[15px] ${CHIP_STYLE[kind]} ${selected && kind === 'asistente' ? 'bg-green-d' : ''}`}>
        <span className="flex items-center gap-1 font-bold whitespace-nowrap"><ChipIcon kind={kind} />{visitTime(visit)}</span>
        {/* Two lines in a 30-minute chip: the time, then the buyer — also while moving (amber and dashed say it waits;
            "Esperando a Ro…" cut the name, the part that matters). */}
        <span className="truncate font-medium">{buyer(visit)}</span>
      </span>
      {/* Hover / keyboard focus on a computer: the place and who booked (board b-ai-chip).
          Not on a phone: there is no hover, and it stayed up after the drawer closed. */}
      {hoverCard && <span
        aria-hidden="true"
        className={`pointer-events-none absolute ${cardLeft ? 'right-2' : 'left-2'} top-[calc(100%+6px)] z-30 hidden w-[220px] rounded-xl border border-border bg-white px-3 py-2.5 text-left text-ink no-underline shadow-float group-hover:block group-focus-visible:block`}
      >
        <span className="block truncate text-[14px] font-medium leading-5">{listingTitle(visit)}</span>
        <span className="block text-[13px] leading-[18px] text-ink-secondary">{kind === 'cancelled' ? COPY.cancelled : bookedBy(visit)}</span>
      </span>}
    </button>
  )
}

function DayColumn({ dayKey, items, hours, span, now, selectedId, onOpen, hoverCard, cardLeft }: {
  dayKey: string; items: WeekItem[]; hours: VisitHours | null; span: [number, number]; now: Date; selectedId: string | null; onOpen: (id: string) => void; hoverCard: boolean; cardLeft: boolean
}) {
  const weekday = DAY_KEYS[(new Date(`${dayKey}T00:00:00Z`).getUTCDay() + 6) % 7]!
  const y = (min: number) => ((min - span[0] * 60) / 60) * HOUR_PX
  const isToday = dayKey === todayKey(now)
  const nowP = limaParts(now.toISOString())
  const nowMin = nowP.hh * 60 + nowP.mm
  const dayItems = items.filter((i) => dayKeyOfIso(i.visit.start) === dayKey)
  return (
    <div role="group" aria-label={dayColumnLabel(dayKey, now)} className="relative min-w-0 flex-1 border-l border-border first:border-l-0" style={{ height: (span[1] - span[0]) * HOUR_PX }}>
      {(hours?.weekly[weekday] ?? []).map((r) => (
        <div
          key={`${r.from}-${r.to}`}
          data-testid="hours-band"
          aria-hidden="true"
          className="absolute inset-x-1 rounded-lg bg-green-soft"
          style={{ top: y(minutesOf(r.from)), height: y(minutesOf(r.to)) - y(minutesOf(r.from)) }}
        />
      ))}
      {dayItems.map((item) => (
        <VisitChip
          key={item.visit.visitId}
          item={item}
          top={y(startMin(item.visit)) + 2}
          height={(lengthMin(item.visit) / 60) * HOUR_PX - 4}
          selected={selectedId === item.visit.visitId}
          onOpen={() => onOpen(item.visit.visitId)}
          hoverCard={hoverCard}
          cardLeft={cardLeft}
        />
      ))}
      {isToday && nowMin >= span[0] * 60 && nowMin <= span[1] * 60 && (
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 z-20 h-0.5 bg-primary" style={{ top: y(nowMin) }}>
          <span className="absolute -left-1 -top-[3px] size-2 rounded-full bg-primary" />
        </div>
      )}
    </div>
  )
}

export default function WeekAgenda({ monday, items, hours, now, desktop, day, onDay, selectedId, onOpen }: Props) {
  const span = spanOf(items, hours)
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i))
  const shown = desktop ? days : [day]
  const today = todayKey(now)
  const hourRows = Array.from({ length: span[1] - span[0] }, (_, i) => span[0] + i)
  const asistenteThisWeek = items.some((i) => i.kind === 'asistente')
  const adminThisWeek = items.some((i) => i.kind === 'admin')
  const movingThisWeek = items.some((i) => i.kind === 'moving')
  const cancelledThisWeek = items.some((i) => i.kind === 'cancelled')
  const unconfirmedThisWeek = items.some((i) => i.kind === 'unconfirmed')

  return (
    <div>
      {!desktop && (
        <div role="group" aria-label="Días de la semana" className="mb-3 grid grid-cols-7 gap-1">
          {days.map((k) => {
            const n = items.filter((i) => i.kind !== 'cancelled' && dayKeyOfIso(i.visit.start) === k).length
            const on = k === day
            return (
              <button
                key={k}
                type="button"
                aria-pressed={on}
                aria-label={`${dayShort(k)} ${dayNumber(k)}${k === today ? ', hoy' : ''}${n ? `, ${n} ${n === 1 ? 'visita' : 'visitas'}` : ''}`}
                onClick={() => onDay(k)}
                className={`flex h-[64px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-2xl font-sans transition-colors ${FOCUS_RING} ${
                  on ? 'bg-secondary text-white' : 'text-ink hover:bg-surface-muted'
                }`}
              >
                <span className={`text-[13px] font-medium leading-4 ${on ? 'text-white' : k === today ? 'text-green-d' : 'text-ink-secondary'}`}>{dayShort(k)}</span>
                <span className="text-[17px] font-medium leading-5">{dayNumber(k)}</span>
                <span aria-hidden="true" className="flex h-1.5 gap-0.5">
                  {Array.from({ length: Math.min(n, 3) }, (_, i) => (
                    <span key={i} className={`size-1.5 rounded-full ${on ? 'bg-white' : 'bg-secondary'}`} />
                  ))}
                </span>
              </button>
            )
          })}
        </div>
      )}

      <div className="overflow-hidden rounded-card border border-border bg-white shadow-card">
        {desktop && (
          <div className="flex border-b border-border pl-14" aria-hidden="true">
            {days.map((k) => (
              <div key={k} className={`min-w-0 flex-1 py-3 text-center font-sans text-[14px] font-medium leading-5 ${k === today ? 'text-green-d' : 'text-ink-secondary'}`}>
                {dayColumnLabel(k, now)}
              </div>
            ))}
          </div>
        )}
        {/* Room above the first hour so its label is never cut. */}
        <div className="relative flex pt-2 pb-2">
          <div className="relative w-14 shrink-0" aria-hidden="true">
            {hourRows.map((h, i) => (
              <span key={h} className="absolute left-2.5 -translate-y-1/2 font-sans text-[12px] leading-4 text-ink-tertiary" style={{ top: i * HOUR_PX }}>
                {h}:00
              </span>
            ))}
          </div>
          <div className="relative flex min-w-0 flex-1">
            {hourRows.map((h, i) => (
              <div key={h} aria-hidden="true" className="pointer-events-none absolute inset-x-0 border-t border-border" style={{ top: i * HOUR_PX }} />
            ))}
            {shown.map((k, i) => (
              // The last columns open their hover card to the left, so it stays on the screen.
              <DayColumn key={k} dayKey={k} items={items} hours={hours} span={span} now={now} selectedId={selectedId} onOpen={onOpen} hoverCard={desktop} cardLeft={i >= 4} />
            ))}
          </div>
        </div>
      </div>

      <ul aria-label="Leyenda" className="mt-3 flex flex-wrap gap-x-5 gap-y-2 font-sans text-[14px] leading-5 text-ink-secondary">
        {asistenteThisWeek && (
          <li className="flex items-center gap-2"><i aria-hidden="true" className="size-4 rounded-[5px] bg-secondary" />{COPY.legendAsistente}</li>
        )}
        <li className="flex items-center gap-2"><i aria-hidden="true" className="size-4 rounded-[5px] bg-white inset-ring-[1.5px] inset-ring-secondary" />{COPY.legendMine}</li>
        {adminThisWeek && (
          <li className="flex items-center gap-2"><Building2 aria-hidden="true" className="size-4 text-secondary" />{COPY.legendAdmin}</li>
        )}
        {movingThisWeek && (
          <li className="flex items-center gap-2"><i aria-hidden="true" className="size-4 rounded-[5px] bg-yellow-soft outline-[1.5px] outline-dashed -outline-offset-[1.5px] outline-ink-secondary" />{COPY.legendMoving}</li>
        )}
        {unconfirmedThisWeek && (
          <li className="flex items-center gap-2"><i aria-hidden="true" className="size-4 rounded-[5px] bg-white outline-[1.5px] outline-dashed -outline-offset-[1.5px] outline-secondary" />{COPY.legendUnconfirmed}</li>
        )}
        {cancelledThisWeek && (
          <li className="flex items-center gap-2"><i aria-hidden="true" className="size-4 rounded-[5px] bg-surface-muted" /><span>{COPY.legendCancelled}</span></li>
        )}
        <li className="flex items-center gap-2"><i aria-hidden="true" className="size-4 rounded-[5px] bg-green-soft" />{COPY.legendHours}</li>
      </ul>
    </div>
  )
}
