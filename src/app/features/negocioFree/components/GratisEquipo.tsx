// PRO-15 — Equipo of a Gratis inmobiliaria: with only her (F59 w-team-solo) the
// plan card says the plan has 1 place and what Negocio costs to add asesores;
// when someone asks to join (F60 w-team-request-gratis) the request offers
// ACTIVAR NEGOCIO, CEDERLE MI LUGAR or No es de aquí — never a «Sí» that
// charges. A request left alone closes after 7 days (the server's rule).
import { CircleCheck } from 'lucide-react'
import Avatar from '@/app/components/ui/Avatar'
import Button from '@/app/components/ui/Button'
import { thumbnail } from '@/lib/imageUrl'
import { dayMonth, type Team, type TeamRequest } from '@/app/features/inmobiliaria/services/membershipService'
import { ago } from '@/app/features/inmobiliaria/lib/teamWords'
import { ActivarLink, usePriceSentence, useSellsNegocio } from './GratisParts'
import { G } from '../gratisWords'

/** Whether the signed-in administradora is the one using the plan's only place. */
export const holdsPlace = (team: Pick<Team, 'members' | 'me'>): boolean => team.members.some((m) => m.uid === team.me.uid && m.attends)

/** F59: «Tu plan tiene 1 lugar y lo usas tú» and the price of adding asesores, with ACTIVAR NEGOCIO. */
export function GratisPlanCard({ inmName }: { inmName: string }) {
  const price = usePriceSentence()
  const sells = useSellsNegocio()
  return (
    <section aria-label="Tu plan" data-testid="gratis-plan-card" className="mt-4 flex flex-col gap-4 rounded-card bg-green-soft p-4 sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 items-start gap-3.5">
        <span aria-hidden="true" className="flex size-11 shrink-0 items-center justify-center rounded-[12px] bg-white text-ink"><CircleCheck className="h-5 w-5" /></span>
        <div className="min-w-0">
          <p className="font-sans text-base font-medium text-ink">{G.soloTitle}</p>
          <p className="text-[15px] text-ink">{G.soloLine(inmName, sells ? price : null)}</p>
        </div>
      </div>
      <ActivarLink className="w-full shrink-0 sm:w-auto" />
    </section>
  )
}

/** F60: someone asks to join and the plan has no free place. */
export function GratisRequestCard({ r, team, now, busy, error, cedeOn, onCede, onNo }: {
  r: TeamRequest; team: Team; now: number; busy: string | null; error: string | null
  cedeOn: boolean; onCede: () => void; onNo: () => void
}) {
  const holds = holdsPlace(team)
  const meta = [G.requestWho, r.requestedAt !== null ? ago(r.requestedAt, now) : null].filter(Boolean).join(' · ')
  return (
    <div data-request="" data-gratis="" className="flex flex-col gap-4 rounded-card bg-green-soft p-4 lg:flex-row lg:items-center">
      <div className="flex min-w-0 flex-1 items-start gap-3.5">
        <Avatar name={r.name} photoUrl={r.photoKey ? thumbnail(r.photoKey) : undefined} size={44} />
        <div className="min-w-0">
          <p className="break-words font-sans text-base font-medium text-ink">{r.name} pide unirse</p>
          <p className="text-[15px] text-ink">{meta}</p>
          <p className="mt-0.5 text-[15px] text-ink">{G.requestLine(team.name || 'Tu inmobiliaria', holds && cedeOn)}</p>
          {error && <p role="alert" className="mt-1 text-[15px] text-error-strong">{error}</p>}
        </div>
      </div>
      <div className="flex flex-col gap-2 lg:w-[280px] lg:shrink-0">
        <ActivarLink className="w-full" />
        <div className="flex flex-wrap items-center gap-2">
          {holds && cedeOn && (
            <Button variant="outline" size="sm" className="flex-1" onClick={onCede} isLoading={busy === `cede:${r.uid}`} disabled={busy !== null}>{G.cede}</Button>
          )}
          <Button variant="ghost" size="sm" className="flex-1 font-normal! normal-case! tracking-normal!" onClick={onNo} isLoading={busy === `decide:${r.uid}:no`} disabled={busy !== null}>{G.notHere}</Button>
        </div>
      </div>
    </div>
  )
}

/** «Si no eliges, su pedido se cierra el 24 de diciembre.» — the earliest closing date of the open requests. */
export function ClosesLine({ requests }: { requests: TeamRequest[] }) {
  const ends = requests.map((r) => r.expiresAt).filter((x): x is number => x !== null)
  if (ends.length === 0) return null
  const day = dayMonth(Math.min(...ends))
  return <p className="mt-3 font-sans text-[15px] text-ink-secondary">{requests.length === 1 ? G.closesOn(day) : G.closesFrom(day)}</p>
}
