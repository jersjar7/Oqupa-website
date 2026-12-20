// NEG-24 — Analítica for an inmobiliaria (concept w-stats, w-an-agent).
//
// An admin: General (the whole inmobiliaria — AN-02's nightly team numbers)
// and Equipo (one line per asesor by name, never ranked, the lines adding up
// to the inmobiliaria; how people arrived; opportunities taken).
// An asesor: only her own homes (her teamMemberAnalytics row) — no Equipo tab.
//
// Counts only, measured, 0 stays 0 (ADR-053/054). Nothing by place: the team
// numbers hold none (spec 04 §4.7), so AN-00's threshold has nothing to apply
// to. «Seguidores» waits for ACC-09 (PROD-11 turns it on); the plan's limit on
// opportunities appears with LEAD-04 — neither is drawn here yet.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { useAuthStore } from '@/stores/authStore'
import { useSetPageMeta } from '@/app/components/shell/pageMetaContext'
import { PhoneProActions, usePhonePro } from '@/app/components/shell/phonePro'
import { PeriodSelect } from '@/app/features/analytics/components/PhoneAnalitica'
import Avatar from '@/app/components/ui/Avatar'
import { DataTable } from '@/app/components/ui/DataTable'
import EmptyState from '@/app/components/ui/EmptyState'
import { FOCUS_RING } from '@/app/components/ui/states'
import { thumbnail } from '@/lib/imageUrl'
import AnalyticsTabs from '@/app/features/analytics/components/AnalyticsTabs'
import AnalyticsSkeleton from '@/app/features/analytics/components/AnalyticsSkeleton'
import OpensTrend from '@/app/features/analytics/components/OpensTrend'
import { HowTheyArrived, TotalsCards } from '@/app/features/analytics/components/ListingNumbers'
import type { PeriodKey, Sources } from '@/app/features/analytics/types'
import { fmt, shortDay } from '@/app/features/analytics/words'
import { readTeam, type Team } from '@/app/features/inmobiliaria/services/membershipService'
import { claimMonthNow, claimsUsed, equipoTable, monthName, type EquipoLine, type MemberAnalytics, type Periods, type TeamAnalytics } from '../lib/teamAnalytics'
import { hasPersonalPage, readMyTeamRow, readTeamAnalytics, readTeamSources } from '../services/negocioService'

type Tab = 'general' | 'equipo'
const ADMIN_TABS: Array<{ value: Tab; label: string }> = [
  { value: 'general', label: 'General' },
  { value: 'equipo', label: 'Equipo' },
]
const PERIODS: Array<{ key: PeriodKey; label: string }> = [
  { key: '7', label: '7 días' },
  { key: '30', label: '30 días' },
  { key: '90', label: '90 días' },
]

const PAGE = 'mx-auto w-full max-w-7xl space-y-5 px-4 py-6 sm:px-6 lg:px-8'
const CARD = 'min-w-0 rounded-[20px] border border-border bg-white shadow-light'

const propiedades = (n: number) => `${fmt(n)} ${n === 1 ? 'propiedad' : 'propiedades'}`

/** TotalsCards reads a listing block; the team counts have no contacts (people do not add up). */
const asBlock = (p: NonNullable<Periods[PeriodKey]>) => ({
  from: p.from,
  to: p.to,
  totals: { ...p.totals, contacts: 0 },
  previous: p.previous ? { ...p.previous, contacts: 0 } : null,
})

function PeriodButtons({ value, onChange }: { value: PeriodKey; onChange: (p: PeriodKey) => void }) {
  // m-w-stats: on a phone with the drawn shell the period is «30 días ▾» in the title row.
  const pro = usePhonePro()
  if (pro) return <PhoneProActions><PeriodSelect value={value} onChange={onChange} /></PhoneProActions>
  return (
    <div role="group" aria-label="Periodo" className="inline-flex rounded-full border border-border bg-white p-1">
      {PERIODS.map((p) => (
        <button
          key={p.key}
          type="button"
          aria-pressed={value === p.key}
          onClick={() => onChange(p.key)}
          className={`h-9 rounded-full px-4 text-sm font-medium ${FOCUS_RING} ${value === p.key ? 'bg-secondary text-white' : 'text-text-secondary hover:text-text-primary'}`}
        >
          {p.label}
        </button>
      ))}
    </div>
  )
}

function NotYet() {
  return (
    <section className={`${CARD} p-6`}>
      <h2 className="font-serif text-[22px] font-normal text-ink">Tus números aparecen mañana</h2>
      <p className="mt-1 text-[15px] text-ink-secondary">Los preparamos cada noche, con los días completos hasta ayer.</p>
    </section>
  )
}

function Failed({ retry }: { retry: () => void }) {
  return <EmptyState icon="offline" tone="muted" title="No pudimos abrir tu analítica." action={{ label: 'Reintentar', variant: 'outline', onClick: retry }} className="py-16" />
}

export default function AnaliticaNegocioPage({ inmId, inmName, role }: { inmId: string; inmName: string; role: 'admin' | 'asesor' }) {
  return role === 'admin' ? <AdminView inmId={inmId} inmName={inmName} /> : <AsesorView inmId={inmId} inmName={inmName} />
}

// ── Opportunities taken this month (claimOpportunity's own counter) ────────

function Opportunities() {
  const user = useAuthStore((s: { user: { claimsThisMonth?: number; claimMonth?: string } | null }) => s.user)
  const used = claimsUsed(user)
  return (
    <section className={`${CARD} p-5 sm:p-7`} data-testid="analitica-opportunities">
      <h2 className="font-serif text-[22px] font-normal leading-tight text-ink">Tus oportunidades</h2>
      <p className="mt-4 font-serif text-[40px] leading-none text-secondary tabular-nums" data-num="claims">{fmt(used)}</p>
      <p className="mt-2 text-[15px] text-ink-secondary">
        {used === 1 ? 'Tomada' : 'Tomadas'} por ti en {monthName(claimMonthNow())}
      </p>
      <Link to="/app/leads" className={`mt-4 inline-flex min-h-11 items-center gap-1 rounded-full font-sans text-[15px] font-medium text-secondary hover:text-secondary-hover ${FOCUS_RING}`}>
        Ver oportunidades <ChevronRight aria-hidden="true" className="h-4 w-4" />
      </Link>
    </section>
  )
}

function PersonalLink({ uid }: { uid: string | undefined }) {
  const [has, setHas] = useState(false)
  useEffect(() => { if (uid) void hasPersonalPage(uid).then(setHas) }, [uid])
  if (!has) return null
  return (
    <Link to="/app/analitica?personal=1" className={`inline-flex min-h-11 items-center gap-1 rounded-full font-sans text-[15px] font-medium text-secondary hover:text-secondary-hover ${FOCUS_RING}`}>
      Tus propiedades personales <ChevronRight aria-hidden="true" className="h-4 w-4" />
    </Link>
  )
}

const TEAM_NOTE = (
  <p className="pb-4 text-center font-serif text-xs font-light italic text-text-tertiary">
    Las visitas de tu equipo y del equipo de Oqupa no cuentan en estos números.
  </p>
)

// ── Admin: General and Equipo ───────────────────────────────────────────────

function AdminView({ inmId, inmName }: { inmId: string; inmName: string }) {
  const uid = useAuthStore((s: { user: { id?: string } | null }) => s.user?.id)
  const pro = usePhonePro()
  const [tab, setTab] = useState<Tab>('general')
  const [period, setPeriod] = useState<PeriodKey>('30')
  const [team, setTeam] = useState<TeamAnalytics | 'none' | 'error' | null>(null)
  const [members, setMembers] = useState<Team['members'] | null>(null)
  const [sources, setSources] = useState<Record<string, Sources | 'error'>>({})

  const load = useCallback(() => {
    setTeam(null)
    void readTeamAnalytics(inmId).then(setTeam)
    void readTeam(inmId).then((out) => setMembers(out.ok ? out.team.members : []))
  }, [inmId])
  useEffect(() => { load() }, [load])

  // «Cómo llegaron» reads every listing's record: only once Equipo is open, once per period.
  useEffect(() => {
    if (tab !== 'equipo' || sources[period] !== undefined) return
    let live = true
    void readTeamSources(inmId, period).then((s) => { if (live) setSources((m) => ({ ...m, [period]: s })) })
    return () => { live = false }
  }, [tab, period, inmId, sources])

  const ready = team && team !== 'none' && team !== 'error' ? team : null
  const block = ready?.periods[period] ?? null
  useSetPageMeta({
    title: 'Analítica',
    subtitle: block ? `${inmName} · ${shortDay(block.from)} – ${shortDay(block.to)}` : inmName,
  })

  if (team === null) return <AnalyticsSkeleton />
  if (team === 'error') return <div className={PAGE}><Failed retry={load} /></div>

  return (
    <div className={PAGE}>
      {ready && block && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <AnalyticsTabs<Tab> value={tab} onChange={setTab} tabs={ADMIN_TABS} phone={pro} />
          <PeriodButtons value={period} onChange={setPeriod} />
        </div>
      )}
      <div id="analytics-tabpanel" role="tabpanel" aria-labelledby={`analytics-tab-${tab}`} className="space-y-5">
        {!ready || !block ? <NotYet /> : tab === 'general' ? (
          <>
            <TotalsCards
              many
              phone={pro ? 'analitica' : false}
              block={asBlock(block)}
              period={period}
              countingSince={ready.countingSince.counts}
              whatsappSince={ready.countingSince.whatsapp}
              publishedDay={null}
              isAll={false}
            />
            <OpensTrend series={ready.series ?? undefined} block={asBlock(block)} period={period} />
          </>
        ) : (
          <>
            <EquipoTable team={ready} period={period} inmName={inmName} members={members} />
            <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start">
              {sources[period] === undefined
                ? <section className={`${CARD} h-[260px] animate-pulse p-5 sm:p-7`} aria-busy="true"><span className="sr-only">Cargando</span></section>
                : sources[period] === 'error'
                  ? <section className={`${CARD} p-5 sm:p-7`}><h2 className="font-serif text-[22px] font-normal text-ink">Cómo llegaron</h2><p className="mt-2 text-[15px] text-ink-secondary">No pudimos cargar esta parte. Vuelve a intentarlo.</p></section>
                  : <HowTheyArrived many sources={sources[period] as Sources} opens={block.totals.seen} />}
              <Opportunities />
            </div>
          </>
        )}
      </div>
      <PersonalLink uid={uid} />
      {ready && TEAM_NOTE}
    </div>
  )
}

function Line({ line, avatar, total = false }: { line: EquipoLine; avatar?: string | null; total?: boolean }) {
  const cell = `px-3 py-3 text-right tabular-nums ${total ? 'font-bold' : 'font-medium'}`
  const c = line.counts
  return (
    <tr className={total ? 'bg-surface-muted' : 'border-b border-border last:border-b-0'} data-line={line.key}>
      <th scope="row" className="px-3 py-3 text-left font-normal">
        <span className="flex min-w-[180px] items-center gap-3">
          {avatar !== undefined
            ? <Avatar name={line.name} photoUrl={avatar ? thumbnail(avatar) : undefined} size={34} />
            : !total && <span aria-hidden="true" className="w-[34px] shrink-0" />}
          <span data-name="" className={`font-sans ${total ? 'font-bold' : 'font-medium'} ${line.uid === null && !total ? 'text-ink-secondary' : 'text-ink'}`}>
            {total ? `Total · ${line.name}` : line.name}
          </span>
        </span>
      </th>
      <td className={cell} data-num="listings">{fmt(line.activeListings)}</td>
      <td className={cell} data-num="shown">{fmt(c.shown)}</td>
      <td className={cell} data-num="seen">{fmt(c.seen)}</td>
      <td className={cell} data-num="saved">{fmt(c.saved)}</td>
      <td className={cell} data-num="whatsapp">{c.whatsapp === null ? <span className="text-ink-tertiary">—</span> : fmt(c.whatsapp)}</td>
    </tr>
  )
}

function EquipoTable({ team, period, inmName, members }: { team: TeamAnalytics; period: PeriodKey; inmName: string; members: Team['members'] | null }) {
  const me = useAuthStore((s: { user: { id?: string; name?: string } | null }) => s.user)
  // Names the nightly row lacks: the team's, and for the viewer her own profile name.
  const names = useMemo(() => {
    const out: Record<string, string> = Object.fromEntries((members ?? []).filter((m) => m.name?.trim()).map((m) => [m.uid, m.name]))
    if (me?.id && me.name?.trim() && !out[me.id]) out[me.id] = me.name
    return out
  }, [members, me?.id, me?.name])
  const t = useMemo(() => equipoTable(team, period, inmName, names), [team, period, inmName, names])
  const photo = (uid: string | null) => (uid ? members?.find((m) => m.uid === uid)?.photoKey ?? null : null)
  const columns = ['Asesor', 'Disponibles hoy', 'Se mostraron', 'Las abrieron', 'Las guardaron', 'WhatsApp'].map((c, i) => (
    <span key={c} className={i === 0 ? '' : 'block text-right'}>{c}</span>
  ))
  const lines = [...t.rows, ...(t.others ? [t.others] : [])]
  return (
    <section className="space-y-2" data-testid="equipo-table" data-adds-up={t.addsUp ? 'yes' : 'no'}>
      {/* A computer: the table. A phone or a narrow window: one card per person, every number visible. */}
      <div className="hidden lg:block">
        <DataTable label="Equipo" columns={columns}>
          {lines.length === 0 && (
            <tr><td colSpan={6} className="px-3 py-8 text-center text-[15px] text-ink-secondary">Nadie del equipo atiende propiedades todavía.</td></tr>
          )}
          {t.rows.map((r) => <Line key={r.key} line={r} avatar={photo(r.uid)} />)}
          {t.others && <Line line={t.others} avatar={undefined} />}
          <Line line={t.total} total />
        </DataTable>
      </div>
      <ul className="space-y-3 lg:hidden" aria-label="Equipo">
        {lines.map((l) => <LineCard key={l.key} line={l} avatar={l.uid ? photo(l.uid) : undefined} />)}
        <LineCard line={t.total} total />
      </ul>
      {t.others && <p className="px-1 text-sm text-ink-secondary">Sin asesor: días sin nadie del equipo a cargo.</p>}
    </section>
  )
}

const CARD_NUMBERS: Array<{ key: 'shown' | 'seen' | 'saved' | 'whatsapp'; label: string }> = [
  { key: 'shown', label: 'Se mostraron' },
  { key: 'seen', label: 'Las abrieron' },
  { key: 'saved', label: 'Las guardaron' },
  { key: 'whatsapp', label: 'WhatsApp' },
]

function LineCard({ line, avatar, total = false }: { line: EquipoLine; avatar?: string | null; total?: boolean }) {
  return (
    <li className={`min-w-0 rounded-[20px] border p-4 shadow-light ${total ? 'border-ink-tertiary bg-surface-muted' : 'border-border bg-white'}`} data-line={line.key}>
      <div className="flex items-center gap-3">
        {avatar !== undefined && <Avatar name={line.name} photoUrl={avatar ? thumbnail(avatar) : undefined} size={34} />}
        <span className="min-w-0 flex-1">
          <span data-name="" className={`block truncate font-sans ${total ? 'font-bold' : 'font-medium'} ${line.uid === null && !total ? 'text-ink-secondary' : 'text-ink'}`}>
            {total ? `Total · ${line.name}` : line.name}
          </span>
          <span className="block text-sm text-ink-secondary" data-num="listings">{line.activeListings === 1 ? '1 disponible hoy' : `${fmt(line.activeListings)} disponibles hoy`}</span>
        </span>
      </div>
      <dl className="mt-3 grid grid-cols-4 gap-2">
        {CARD_NUMBERS.map((n) => {
          const v = line.counts[n.key]
          return (
            <div key={n.key} className="min-w-0">
              <dt className="text-[13px] leading-tight text-ink-secondary">{n.label}</dt>
              <dd className={`mt-1 tabular-nums text-ink ${total ? 'font-bold' : 'font-medium'}`} data-num={n.key}>{v === null ? <span className="text-ink-tertiary">—</span> : fmt(v)}</dd>
            </div>
          )
        })}
      </dl>
    </li>
  )
}

// ── Asesor: only her homes ──────────────────────────────────────────────────

function AsesorView({ inmId, inmName }: { inmId: string; inmName: string }) {
  const uid = useAuthStore((s: { user: { id?: string } | null }) => s.user?.id)
  const [period, setPeriod] = useState<PeriodKey>('30')
  const [row, setRow] = useState<MemberAnalytics | 'none' | 'error' | null>(null)
  const load = useCallback(() => {
    if (!uid) return
    setRow(null)
    void readMyTeamRow(inmId, uid).then(setRow)
  }, [inmId, uid])
  useEffect(() => { load() }, [load])

  const ready = row && row !== 'none' && row !== 'error' ? row : null
  const block = ready?.periods[period] ?? null
  useSetPageMeta({
    title: 'Analítica',
    subtitle: ready
      ? `${ready.activeListings === 1 ? 'Tu propiedad' : `Tus ${propiedades(ready.activeListings)}`} en ${inmName}${block ? ` · ${shortDay(block.from)} – ${shortDay(block.to)}` : ''}`
      : inmName,
  })

  if (row === null) return <AnalyticsSkeleton />
  if (row === 'error') return <div className={PAGE}><Failed retry={load} /></div>

  return (
    <div className={PAGE}>
      {ready && <div className="flex justify-end"><PeriodButtons value={period} onChange={setPeriod} /></div>}
      {!ready || !block ? <NotYet /> : (
        <>
          <TotalsCards
            many
            block={asBlock(block)}
            period={period}
            countingSince={ready.countingSince.counts}
            whatsappSince={ready.countingSince.whatsapp}
            publishedDay={null}
            isAll={false}
          />
          <p className="-mt-2 px-1 text-sm text-ink-secondary">Estos números cuentan solo los días en que estuviste a cargo.</p>
          <div className="grid gap-5 lg:grid-cols-2 lg:items-start">
            <section className={`${CARD} p-5 sm:p-7`} data-testid="analitica-mine">
              <h2 className="font-serif text-[22px] font-normal leading-tight text-ink">Cada propiedad</h2>
              <p className="mt-2 text-[15px] text-ink-secondary">Míralas una por una en Propiedades.</p>
              <Link to="/app/listings" className={`mt-4 inline-flex min-h-11 items-center gap-1 rounded-full font-sans text-[15px] font-medium text-secondary hover:text-secondary-hover ${FOCUS_RING}`}>
                Ver Propiedades <ChevronRight aria-hidden="true" className="h-4 w-4" />
              </Link>
            </section>
            <Opportunities />
          </div>
        </>
      )}
      <PersonalLink uid={uid} />
      {ready && TEAM_NOTE}
    </div>
  )
}
