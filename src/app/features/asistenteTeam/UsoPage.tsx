// ASI-15 — Uso del mes (board w-ai-usage): this Lima month, per asesor, what
// their asistentes did — conversations, visits she booked, chats she passed
// to the asesor, and her messages against the 950 — and the visits the
// asistentes booked each of the last 7 days. For an admin of the inmobiliaria
// (asistente.teamUsage, AS-11). Numbers only.
import { useCallback, useEffect, useRef, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { Sparkles } from 'lucide-react'
import { useSetPageMeta } from '@/app/components/shell/pageMetaContext'
import { BarChart, DataTable, EmptyState, PageSkeleton } from '@/app/components/ui'
import AsistenteTabs, { TABS_TITLE } from '@/app/features/asistenteMine/components/AsistenteTabs'
import { PAGE, useTeamGate } from './EquipoPage'
import { isGone, readTeamUsage, type TeamUsage } from './teamService'
import { COPY, dayLabels, monthName } from './teamWords'
import { Person, PrivLine, Stat } from './components/TeamParts'

export default function UsoPage() {
  const gate = useTeamGate()
  useSetPageMeta({ title: TABS_TITLE })
  if (gate.state === 'loading') return <div className={PAGE}><PageSkeleton rows={4} /></div>
  if (gate.state === 'out') return <Navigate to="/app/asistente" replace />
  return <Uso inmId={gate.inmId} asesor={gate.asesor} />
}

type Load = { kind: 'loading' } | { kind: 'error'; message: string } | { kind: 'gone' } | { kind: 'ready'; usage: TeamUsage }

function Uso({ inmId, asesor }: { inmId: string; asesor: boolean }) {
  const [load, setLoad] = useState<Load>({ kind: 'loading' })
  const seq = useRef(0)
  const read = useCallback(async () => {
    const mine = ++seq.current
    setLoad({ kind: 'loading' })
    const out = await readTeamUsage(inmId)
    if (mine !== seq.current) return
    if (out.ok) setLoad({ kind: 'ready', usage: out.value })
    else setLoad(isGone(out.code) ? { kind: 'gone' } : { kind: 'error', message: out.message })
  }, [inmId])
  useEffect(() => { void read() }, [read])

  if (load.kind === 'gone') return <Navigate to="/app/asistente" replace />
  if (load.kind === 'loading') return <div className={PAGE}><AsistenteTabs className="mb-5" mine={asesor} /><PageSkeleton rows={4} /></div>
  if (load.kind === 'error') {
    return (
      <div className={PAGE}>
        <AsistenteTabs className="mb-5" mine={asesor} />
        <EmptyState className="py-16" tone="muted" icon={<Sparkles className="h-[26px] w-[26px]" strokeWidth={2} />} title={load.message}
          action={{ label: COPY.retry, variant: 'outline', onClick: () => void read() }} />
      </div>
    )
  }
  const u = load.usage
  const labels = dayLabels(u.days.map((d) => d.date))
  const dash = <span className="text-ink-secondary">—</span>
  return (
    <div className={PAGE}>
      <AsistenteTabs className="mb-5" mine={asesor} />
      <p className="mb-4 font-sans text-[15px] leading-5 text-ink-secondary">{`Este mes · ${monthName(u.month.from)}`}</p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Stat value={u.totals.conversations} label={COPY.attended} />
        <Stat value={u.totals.visitsByAsistente} label={COPY.booked} />
        <Stat value={u.totals.handedOff} label={COPY.handedOff} />
      </div>
      {/* UI review r1: the table takes the whole width (it was cut beside the chart); the chart below. */}
      <div className="mt-4 flex flex-col gap-4">
        <DataTable label={COPY.tabUsage} columns={[COPY.colAsesor, COPY.colConversations, COPY.colBooked, COPY.colHanded, COPY.colMessages]}>
          {u.members.map((m) => (
            <tr key={m.uid} className="h-16 border-b border-border last:border-b-0 [&>td]:px-3 [&>td]:align-middle">
              <td>
                <span className="flex items-center gap-2.5">
                  <Person name={m.name} photoKey={m.photoKey} size={32} />
                  <span className="whitespace-nowrap font-medium">{m.name}</span>
                </span>
              </td>
              <td className="font-medium">{m.conversations ?? dash}</td>
              <td className="font-medium">{m.visitsByAsistente ?? dash}</td>
              <td className="font-medium">{m.handedOff ?? dash}</td>
              <td className="whitespace-nowrap">{m.messages ? <><span className="font-medium">{m.messages.count}</span><span className="text-ink-secondary"> de {m.messages.cap}</span></> : dash}</td>
            </tr>
          ))}
        </DataTable>
        <section aria-label={COPY.perDay} className="w-full max-w-[560px] rounded-card bg-white px-5 py-4 shadow-card">
          <h2 className="font-sans text-[15px] font-medium leading-5 text-ink">{COPY.perDay}</h2>
          <div className="mt-4">
            <BarChart label={COPY.perDay} data={u.days.map((d, i) => ({ label: labels[i]!, value: d.visits }))} tone="solid" fill height={140} unit={['visita', 'visitas']} labelled />
          </div>
          <p className="mt-3 font-sans text-[14px] leading-5 text-ink-secondary">{COPY.perDayNote}</p>
        </section>
      </div>
      <PrivLine className="mt-3" />
      {u.truncated && <p className="mt-2 font-sans text-[14px] text-ink-secondary">{COPY.truncated}</p>}
    </div>
  )
}
