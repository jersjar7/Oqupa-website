// NEG-20 — the business Resumen (concept w-resumen, W-F12), for an
// inmobiliaria's admins: the whole inmobiliaria's last 30 days (AN-02's
// nightly team numbers — the sum of its listings' own numbers for the same
// days, so they equal the rows of Propiedades), «Las abrieron, por semana»,
// and three things to check: its listings, its team, the listings nobody
// attends. Counts only, never a ranking of people (DIRECTION rule 9).
import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight, House, UserRoundX, Users } from 'lucide-react'
import { useAuthStore } from '@/stores/authStore'
import { useSetPageMeta } from '@/app/components/shell/pageMetaContext'
import { usePhonePro } from '@/app/components/shell/phonePro'
import BarChart from '@/app/components/ui/BarChart'
import EmptyState, { PageSkeleton } from '@/app/components/ui/EmptyState'
import { FOCUS_RING } from '@/app/components/ui/states'
import { TotalsCards } from '@/app/features/analytics/components/ListingNumbers'
import { fmt } from '@/app/features/analytics/words'
import { readTeam, type Team } from '@/app/features/inmobiliaria/services/membershipService'
import { firstName, greeting, weeklyOpens, type TeamNumbers } from '../lib/negocioNumbers'
import { listCompanyListings, readTeamNumbers, loadRows, type Row } from '../services/negocioService'
import { readFirstStepFlags } from '../services/firstSteps'
import VerifyBanner from '@/app/features/identityCheck/VerifyBanner'
import PrimerosPasos, { type FirstStepFlags } from '../components/PrimerosPasos'

const PAGE = 'mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8'
const CARD = 'min-w-0 rounded-[20px] border border-border bg-white shadow-light'

const plural = (n: number, one: string, many: string) => `${fmt(n)} ${n === 1 ? one : many}`

export default function ResumenPage({ inmId, inmName }: { inmId: string; inmName: string }) {
  const name = useAuthStore((s: { user: { name?: string } | null }) => s.user?.name ?? '')
  const hello = firstName(name)
  // VAR-60 (m-w-resumen): the drawn phone page, behind `phonePro`.
  const pro = usePhonePro()

  const [numbers, setNumbers] = useState<TeamNumbers | 'none' | 'error' | null>(null)
  const [rows, setRows] = useState<Row[] | 'error' | null>(null)
  const [team, setTeam] = useState<Team | 'error' | null>(null)
  const [flags, setFlags] = useState<FirstStepFlags | null>(null)
  // NEG-28 (F74): with no numbers yet the page says what Negocio is now — the first steps, as drawn.
  const first = numbers === 'none' && team !== null && team !== 'error'
  useSetPageMeta(first
    ? { title: 'Oqupa Negocio está activo', subtitle: `${inmName} · ${team.places.seats} lugares · ${team.places.used} en uso` }
    : { title: hello ? `${greeting()}, ${hello}` : greeting(), subtitle: `${inmName} · últimos 30 días` })

  const load = useCallback(() => {
    setNumbers(null)
    void readTeamNumbers(inmId).then(setNumbers)
    void listCompanyListings(inmId)
      .then(async (out) => (out.ok ? setRows(await loadRows(out.listings, false)) : setRows('error')))
      .catch(() => setRows('error'))
    void readTeam(inmId).then((out) => setTeam(out.ok ? out.team : 'error'))
    void readFirstStepFlags(inmId).then(setFlags)
  }, [inmId])
  useEffect(() => { load() }, [load])

  if (numbers === null) return <div className={PAGE}><PageSkeleton rows={3} /></div>
  if (numbers === 'error') {
    return (
      <div className={PAGE}>
        <EmptyState icon="offline" tone="muted" title="No pudimos cargar tus números." action={{ label: 'Reintentar', variant: 'outline', onClick: load }} className="py-16" />
      </div>
    )
  }

  const p = numbers === 'none' ? null : numbers.period30
  const weeks = numbers === 'none' ? [] : weeklyOpens(numbers.series, numbers.dataTo || p!.to)

  return (
    <div className={`${PAGE} space-y-4`}>
      <VerifyBanner inmId={inmId} />
      {numbers === 'none' && team === null ? (
        <PageSkeleton rows={2} />
      ) : first && flags ? (
        <PrimerosPasos
          inmId={inmId}
          seats={team.places.seats}
          used={team.places.used}
          free={team.places.free}
          invited={team.members.length > 1 || team.invitations.length > 0}
          propertyCount={Array.isArray(rows) ? rows.length : null}
          flags={flags}
        />
      ) : numbers === 'none' && first ? (
        <PageSkeleton rows={2} />
      ) : numbers === 'none' || !p ? (
        <section className={`${CARD} p-6`}>
          <h2 className="font-serif text-[22px] font-normal text-ink">Tus números aparecen mañana</h2>
          <p className="mt-1 text-[15px] text-ink-secondary">Los preparamos cada noche, con los días completos hasta ayer.</p>
        </section>
      ) : (
        <>
          <TotalsCards
            many
            phone={pro ? 'resumen' : false}
            block={{ from: p.from, to: p.to, totals: { ...p.totals, contacts: 0 }, previous: p.previous ? { ...p.previous, contacts: 0 } : null }}
            period="30"
            countingSince={numbers.countingSince.counts}
            whatsappSince={numbers.countingSince.whatsapp}
            publishedDay={null}
            isAll={false}
          />
          {!pro && <section className={`${CARD} p-5 sm:p-7`} data-testid="resumen-weeks">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <h2 className="font-serif text-[22px] font-normal leading-tight text-ink">Las abrieron, por semana</h2>
              {weeks.length > 0 && (
                <p className="text-[15px] text-ink-secondary">
                  {weeks.length === 1 ? 'la última semana' : `últimas ${weeks.length} semanas`} · todas las propiedades
                </p>
              )}
            </div>
            <div className="mt-4">
              <BarChart
                label="Veces que las abrieron, por semana"
                data={weeks.map((w) => ({ label: w.label, value: w.value }))}
                notEnoughData={weeks.length === 0}
                height={170}
                tone="solid"
                fill
                labelled
              />
            </div>
          </section>}
        </>
      )}

      <ThingsToCheck rows={rows} team={team} pro={pro} />
    </div>
  )
}

function Thing({ to, icon, title, line, row = false }: { to: string; icon: ReactNode; title: string; line: string; row?: boolean }) {
  return (
    <Link
      to={to}
      className={`${row ? 'flex min-h-[84px] items-center gap-3 py-3' : `${CARD} flex min-h-[76px] items-center gap-3 p-4`} transition-colors hover:bg-surface-muted ${FOCUS_RING}`}
    >
      <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-[12px] bg-green-soft text-secondary">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block font-sans text-base font-medium text-ink">{title}</span>
        <span className="block text-[15px] text-ink-secondary">{line}</span>
      </span>
      <ChevronRight aria-hidden="true" className="h-5 w-5 shrink-0 text-ink-secondary" />
    </Link>
  )
}

/** The three things to check — each one a count read now, and the page where it is fixed. */
function ThingsToCheck({ rows, team, pro }: { rows: Row[] | 'error' | null; team: Team | 'error' | null; pro: boolean }) {
  if (rows === null || team === null) return <PageSkeleton rows={1} />
  const items: ReactNode[] = []
  if (rows !== 'error') {
    const available = rows.filter((r) => r.status === 'active').length
    const paused = rows.filter((r) => r.status === 'deactivated' || r.status === 'expired').length
    items.push(
      <Thing key="props" row={pro} to="/app/listings" icon={<House className="h-5 w-5" />}
        title={plural(available, 'propiedad disponible', 'propiedades disponibles')}
        line={plural(paused, 'pausada', 'pausadas')} />,
    )
  }
  if (team !== 'error') {
    const attend = team.members.filter((m) => m.attends).length
    const extra = [
      plural(team.invitations.length, 'invitación', 'invitaciones'),
      `${fmt(team.requests.length)} ${team.requests.length === 1 ? 'pide' : 'piden'} unirse`,
    ].join(' · ')
    items.push(
      <Thing key="team" row={pro} to="/app/inmobiliaria/equipo" icon={<Users className="h-5 w-5" />}
        title={plural(attend, 'asesor', 'asesores')} line={extra} />,
    )
  }
  // m-w-resumen draws only the first two, in one card.
  if (rows !== 'error' && !pro) {
    const open = rows.filter((r) => r.status === 'active')
    const none = open.filter((r) => r.asesorUid === null).length
    items.push(
      <Thing key="none" row={pro} to="/app/listings" icon={<UserRoundX className="h-5 w-5" />}
        title={`${fmt(none)} sin asesor`}
        line={none === 0 ? 'Todas las disponibles tienen quién atienda' : 'Sus compradores no tienen a quién escribir'} />,
    )
  }
  if (items.length === 0) return null
  if (pro) return <div className={`${CARD} divide-y divide-separator px-4`} data-testid="resumen-things">{items}</div>
  return <div className="grid gap-3 sm:gap-4 lg:grid-cols-3" data-testid="resumen-things">{items}</div>
}
