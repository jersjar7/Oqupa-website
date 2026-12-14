// ASI-15 — one asesor's asistente, as his admin sees it (board w-ai-agent):
// her state, Encendida, this week's numbers, his connections (the number
// masked) and his visit hours. Read from the same asistente.team answer as
// the table — never a buyer's name, number or words, never a chat.
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { ArrowLeft, CalendarDays, Check, Mail, MessageCircle, Sparkles } from 'lucide-react'
import { useSetPageMeta } from '@/app/components/shell/pageMetaContext'
import { Button, ConfirmDialog, EmptyState, PageSkeleton, Switch, ToastProvider, useToast } from '@/app/components/ui'
import { FOCUS_RING } from '@/app/components/ui/states'
import { useToastLift } from '@/app/components/ui/Toast'
import { useIsDesktop } from '@/hooks/useMediaQuery'
import { TABS_TITLE, TEAM_PATH } from '@/app/features/asistenteMine/components/AsistenteTabs'
import { PAGE, useTeamGate } from './EquipoPage'
import { isGone, readTeam, remindMember, switchMember, type Member, type Team } from './teamService'
import { COPY, convLine, firstName, hoursRows, remindLabel, remindToast } from './teamWords'
import { CalendarCell, Person, PrivLine, Row, Section, Stat, StateBadge, WhatsappCell } from './components/TeamParts'

export default function AsesorPage() {
  const gate = useTeamGate()
  useSetPageMeta({ title: TABS_TITLE })
  if (gate.state === 'loading') return <div className={PAGE}><PageSkeleton rows={4} /></div>
  if (gate.state === 'out') return <Navigate to="/app/asistente" replace />
  return (
    <ToastProvider>
      <Asesor inmId={gate.inmId} />
    </ToastProvider>
  )
}

type Load = { kind: 'loading' } | { kind: 'error'; message: string } | { kind: 'gone' } | { kind: 'ready'; team: Team }

function Asesor({ inmId }: { inmId: string }) {
  const { uid = '' } = useParams()
  const toast = useToast()
  const [load, setLoad] = useState<Load>({ kind: 'loading' })
  const [busy, setBusy] = useState(false)
  const busyRef = useRef(false)
  const [asking, setAsking] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [epoch, setEpoch] = useState(0)
  const seq = useRef(0)
  useToastLift(useIsDesktop() ? 0 : 64)

  const read = useCallback(async (quiet = false) => {
    const mine = ++seq.current
    if (!quiet) setLoad({ kind: 'loading' })
    const out = await readTeam(inmId)
    if (mine !== seq.current) return
    if (out.ok) { setLoad({ kind: 'ready', team: out.value }); return }
    if (isGone(out.code)) { setLoad({ kind: 'gone' }); return }
    if (!quiet) setLoad({ kind: 'error', message: out.message })
  }, [inmId])
  useEffect(() => { void read() }, [read])

  const back = (
    <Link to={TEAM_PATH} className={`mb-4 inline-flex min-h-11 items-center gap-1.5 rounded-full font-sans text-[15px] font-medium text-secondary ${FOCUS_RING}`}>
      <ArrowLeft className="h-[18px] w-[18px]" strokeWidth={2} aria-hidden="true" />{COPY.back}
    </Link>
  )
  if (load.kind === 'gone') return <Navigate to="/app/asistente" replace />
  if (load.kind === 'loading') return <div className={PAGE}>{back}<PageSkeleton rows={4} /></div>
  if (load.kind === 'error') {
    return (
      <div className={PAGE}>
        {back}
        <EmptyState className="py-16" tone="muted" icon={<Sparkles className="h-[26px] w-[26px]" strokeWidth={2} />} title={load.message}
          action={{ label: COPY.retry, variant: 'outline', onClick: () => void read() }} />
      </div>
    )
  }
  const m: Member | undefined = load.team.members.find((x) => x.uid === uid)
  if (!m) {
    return <div className={PAGE}>{back}<EmptyState className="py-16" tone="muted" icon={<Sparkles className="h-[26px] w-[26px]" strokeWidth={2} />} title={COPY.notFound} /></div>
  }
  const first = firstName(m.name)
  const paused = load.team.paused

  const claim = () => { if (busyRef.current) return false; busyRef.current = true; setBusy(true); return true }
  const release = () => { busyRef.current = false; setBusy(false) }
  const doSwitch = async (on: boolean) => {
    if (!claim()) return
    setError(null)
    const out = await switchMember(inmId, m.uid, on)
    release()
    if (!out.ok) {
      if (asking) setError(out.message)
      else toast.show({ kind: 'error', message: out.message })
      setEpoch((n) => n + 1)
      void read(true)
      return
    }
    setAsking(false)
    setEpoch((n) => n + 1)
    toast.show({ kind: 'done', message: on ? COPY.onToast(first) : COPY.offToast(first) })
    void read(true)
  }
  const doRemind = async () => {
    if (!m.remind || !claim()) return
    const out = await remindMember(inmId, m.uid, m.remind.kind)
    release()
    if (!out.ok) { toast.show({ kind: 'error', message: out.message }); return }
    toast.show(remindToast(out.value, first))
    void read(true)
  }

  const week = m.week
  const hours = hoursRows(m.hours)
  return (
    <div className={PAGE}>
      {back}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3.5">
          <Person name={m.name} photoKey={m.photoKey} size={60} />
          <div className="min-w-0">
            <h1 className="font-serif text-[28px] font-normal leading-9 text-ink">{COPY.agentTitle(m.name)}</h1>
            <div className="mt-1"><StateBadge state={m.state} /></div>
          </div>
        </div>
        {m.canSwitch && !paused && (
          <Switch key={epoch} label={COPY.colOn} checked={m.enabled} onChange={(next) => { if (next) return doSwitch(true); setError(null); setAsking(true) }} onError={() => {}} />
        )}
        {m.remind && (
          m.remind.sentToday ? (
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap font-sans text-[15px] text-ink-secondary">
              <Check className="h-[18px] w-[18px]" strokeWidth={2.2} aria-hidden="true" />{COPY.sentToday}
            </span>
          ) : (
            <Button variant="outline" size="sm" disabled={busy} onClick={() => void doRemind()}>
              <Mail className="h-[18px] w-[18px]" strokeWidth={2} aria-hidden="true" />{remindLabel(m.remind.kind)}
            </Button>
          )
        )}
      </div>

      <div className="mt-5 grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
        <div className="flex flex-col gap-4">
          {week && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <Stat value={week.conversations} label={COPY.convWeek} />
                <Stat value={week.visits} label={COPY.visitsWeek} />
              </div>
              <Section title={COPY.thisWeek}>
                <div className="mt-1">
                  <Row label={COPY.waitingFor(first)} value={week.waiting} />
                  <Row label={COPY.handedTo(first)} value={week.handedOff} />
                  <Row label={COPY.changed} value={week.visitsChanged} />
                </div>
              </Section>
            </>
          )}
          <PrivLine />
        </div>
        <div className="flex flex-col gap-4">
          <Section title={COPY.connections}>
            <div className="mt-1">
              <Row
                label={<span className="flex items-center gap-2.5"><MessageCircle className="h-5 w-5 shrink-0 text-secondary" strokeWidth={1.8} aria-hidden="true" /><span><span className="block">{COPY.whatsapp}</span>{m.whatsapp.phone && <span className="block text-[14px] text-ink-secondary">{m.whatsapp.phone}</span>}</span></span>}
                value={<WhatsappCell state={m.whatsapp.state} />}
              />
              <Row
                label={<span className="flex items-center gap-2.5"><CalendarDays className="h-5 w-5 shrink-0 text-secondary" strokeWidth={1.8} aria-hidden="true" />{COPY.calendar}</span>}
                value={<CalendarCell state={m.calendar.state} />}
              />
            </div>
          </Section>
          <Section title={COPY.hours}>
            <div className="mt-1">
              {hours.length ? hours.map((h) => <Row key={h.days} label={h.days} value={h.hours} />) : <Row label={COPY.noHours} value="" />}
            </div>
          </Section>
        </div>
      </div>

      <ConfirmDialog
        open={asking}
        tone="main"
        leading={<Person name={m.name} photoKey={m.photoKey} size={56} />}
        title={COPY.offTitle(first)}
        subtitle={week ? convLine(week.conversations) : undefined}
        body={COPY.offBody(first)}
        confirmLabel={COPY.off}
        cancelLabel={COPY.cancel}
        saving={busy}
        error={error}
        onConfirm={() => void doSwitch(false)}
        onCancel={() => { setAsking(false); setEpoch((n) => n + 1) }}
      />
    </div>
  )
}
