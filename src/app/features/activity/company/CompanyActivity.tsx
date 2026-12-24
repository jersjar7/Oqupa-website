// ACT-CO — Actividad of an inmobiliaria (Batch D2, Z50 and Z51).
//
//   Z50  an asesor sees only what SHE changed in the company's listings,
//        «Hecho por ti y por tu IA».
//   Z51  the administradora has a switch: «Mi actividad» (the same, her own)
//        and the inmobiliaria's name — «Hecho en Sol del Norte», the whole
//        team's edits by person. She never sees anyone's personal activity:
//        the rules only open rows that carry the inmobiliaria's id.
//
// Deshacer is drawn on these rows but not built: the server's undo reverses
// a personal description only; undoing a company edit is a separate server
// item (see the verification doc).
import { useMemo, useState, type ReactNode } from 'react'
import { ChevronDown, FileText, Images, MapPin, Ruler, Tag } from 'lucide-react'
import { Avatar, EmptyState, PageSkeleton, SegmentedControl } from '@/app/components/ui'
import { useAuthStore } from '@/stores/authStore'
import { thumbnail } from '@/lib/imageUrl'
import { useListingNames } from '../hooks/useMyActivity'
import {
  clockLabel, detailLine, groupByDay, memberTitle, teamTitle, typeOf,
  type ChangeKind, type CompanyEvent,
} from './companyEvents'
import { useAdminName, useOwnCompanyActivity, useTeamCompanyActivity, useTeamPeople } from './useCompanyActivity'

const ICON: Record<ChangeKind, typeof Tag> = { price: Tag, photos: Images, description: FileText, specs: Ruler, location: MapPin }
const NOT_YET = new Set(['permission-denied', 'failed-precondition'])

type Scope = 'mine' | 'team'
type Chip = 'all' | 'changes' | 'refused'
type Span = 'all' | 'today' | 'week'

export interface CompanyActivityProps {
  inmId: string
  inmName: string
  role: 'admin' | 'asesor'
  uid: string
}

export default function CompanyActivity({ inmId, inmName, role, uid }: CompanyActivityProps) {
  const admin = role === 'admin'
  const [scope, setScope] = useState<Scope>(admin ? 'team' : 'mine')
  const team = scope === 'team'
  const own = useOwnCompanyActivity(inmId, uid)
  const all = useTeamCompanyActivity(inmId, admin && team)
  const people = useTeamPeople(inmId, admin && team)
  // Her own edits carry her name even if the team list did not name her.
  const myName = useAuthStore((s) => s.user?.name)
  const personOf = (u: string | null | undefined): { name: string; photoKey: string | null } | undefined =>
    (u ? people.data?.[u] : undefined) ?? (u && u === uid && myName ? { name: myName, photoKey: null } : undefined)
  const adminName = useAdminName(inmId, !admin)
  const q = team ? all : own

  const [chip, setChip] = useState<Chip>('all')
  const [who, setWho] = useState('')
  const [span, setSpan] = useState<Span>('all')

  const rows = useMemo(() => {
    const now = new Date()
    const start = span === 'today' ? startOfLimaDay(now) : span === 'week' ? startOfLimaDay(now) - 6 * 86400000 : 0
    return (q.data ?? []).filter((e) => {
      if (chip === 'refused') return false // refused rows are the person's own, never a company row
      if (who && e.actorUid !== who) return false
      return !e.at || e.at.getTime() >= start
    })
  }, [q.data, chip, who, span])
  const names = useListingNames(rows.map((e) => ({ target: e.listingId ? { kind: 'listing', id: e.listingId } : null })))
  const groups = useMemo(() => groupByDay(rows), [rows])

  const code = (q.error as { code?: string } | null)?.code ?? ''
  return (
    <div>
      {admin && (
        <div className="mb-5 flex justify-end">
          <SegmentedControl<Scope>
            label="Qué actividad ver"
            className="w-full max-w-[300px]"
            value={scope}
            onChange={setScope}
            options={[{ value: 'mine', label: 'Mi actividad' }, { value: 'team', label: inmName }]}
          />
        </div>
      )}
      <h2 className="font-serif text-xl font-normal text-ink">{team ? `Hecho en ${inmName}` : 'Hecho por ti y por tu IA'}</h2>
      <p className="mt-1 text-[15px] text-ink-secondary">
        {team
          ? 'Los cambios del equipo en las propiedades de la inmobiliaria, a mano y con IA. No ves la actividad personal de nadie.'
          : `Lo que cambias a mano en las propiedades de ${inmName} también queda aquí.`}
      </p>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        {(['all', 'changes', 'refused'] as const).map((k) => (
          <button
            key={k}
            type="button"
            aria-pressed={chip === k}
            onClick={() => setChip(k)}
            className={`h-10 rounded-full px-3.5 font-sans text-[15px] font-medium ${chip === k ? 'bg-secondary text-white' : 'bg-white text-ink inset-ring-1 inset-ring-border'}`}
          >
            {k === 'all' ? 'Todo' : k === 'changes' ? 'Cambios' : 'Rechazadas'}
          </button>
        ))}
        <span className="grow" />
        <SelectChip label={team ? 'Persona' : 'Cuenta'} value={team ? who : ''} onChange={(v) => team && setWho(v)}>
          {team
            ? <><option value="">Persona</option>{[...new Set((q.data ?? []).map((e) => e.actorUid).filter((u): u is string => !!u))].map((u) => <option key={u} value={u}>{personOf(u)?.name ?? 'Un asesor'}</option>)}</>
            : <option value="">{inmName}</option>}
        </SelectChip>
        <SelectChip label="Fechas" value={span} onChange={(v) => setSpan(v as Span)}>
          <option value="today">Hoy</option>
          <option value="week">Esta semana</option>
          <option value="all">Todo el tiempo</option>
        </SelectChip>
      </div>

      {q.isLoading ? (
        <div className="mt-4"><PageSkeleton rows={3} /></div>
      ) : q.error ? (
        NOT_YET.has(code)
          ? <EmptyState className="mt-12" icon="lock" tone="muted" title="Tu actividad todavía no está disponible" line="Pronto verás aquí cada cambio." />
          : <EmptyState className="mt-12" icon="offline" tone="muted" title="No pudimos cargar tu actividad" line="Revisa tu internet y vuelve a intentarlo." action={{ label: 'Reintentar', variant: 'outline', onClick: () => void q.refetch() }} />
      ) : groups.length === 0 ? (
        <EmptyState className="mt-12" icon="search" title="Aún no hay actividad" line={team ? 'Aquí verás cada cambio del equipo.' : 'Aquí verás cada cambio que hagas.'} />
      ) : (
        <div className="mt-3 rounded-2xl border border-border bg-white px-4 pb-2 shadow-card sm:px-[22px]">
          {groups.map((g) => (
            <section key={g.key} aria-label={g.label}>
              <h3 className="pb-1 pt-4 font-sans text-sm font-medium uppercase text-ink-secondary">{g.label}</h3>
              <ul>
                {g.rows.map((e) => (
                  <Row key={e.id} e={e} team={team} inmName={inmName} listing={e.listingId ? names[e.listingId] : undefined} person={personOf(e.actorUid)} />
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}

      <p className="mt-3 flex items-start gap-2.5 text-[15px] text-ink">
        {team
          ? 'Quien hizo el cambio lo ve también en su propia Actividad.'
          : admin
            ? 'Lo que cambias a mano en las propiedades de la inmobiliaria queda aquí.'
            : `Las propiedades de ${inmName} son de la inmobiliaria: aquí ves solo tus cambios. ${adminName.data ? `${adminName.data}, la administradora,` : 'La administradora'} ve los de todo el equipo.`}
      </p>
    </div>
  )
}

function Row({ e, team, inmName, listing, person }: {
  e: CompanyEvent; team: boolean; inmName: string
  listing?: { label: string; found: boolean }; person?: { name: string; photoKey: string | null }
}) {
  const kind = e.ai ? 'description' : e.kinds[0] && e.kinds.length === 1 ? e.kinds[0] : null
  const Icon = kind ? ICON[kind] : FileText
  const thing = typeOf(listing?.found ? listing.label : undefined)
  const detail = detailLine(e, listing, team ? undefined : inmName)
  const name = person?.name ?? 'Un asesor'
  return (
    <li className="flex items-start gap-3 py-3">
      <span className="w-[46px] shrink-0 pt-2.5 text-sm text-ink-secondary">{clockLabel(e.at)}</span>
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-green-soft text-green-d">
        <Icon aria-hidden="true" className="h-5 w-5" strokeWidth={2} />
      </span>
      <div className="min-w-0 grow">
        <p className="text-base font-medium text-ink">{team ? teamTitle(e, thing) : memberTitle(e, thing)}</p>
        {team && (
          <p className="mt-0.5 flex items-center gap-2 text-sm text-ink">
            <Avatar name={name} photoUrl={person?.photoKey ? thumbnail(person.photoKey) : undefined} size={26} />
            <span className="whitespace-nowrap">{name}</span>
          </p>
        )}
        <p className="mt-0.5 break-words text-sm text-ink-secondary">{detail}</p>
      </div>
    </li>
  )
}

/** A native menu drawn as a chip (the drawn «Persona ▾», «Hoy ▾»). */
function SelectChip({ label, value, onChange, children }: { label: string; value: string; onChange: (v: string) => void; children: ReactNode }) {
  return (
    <label className="relative inline-flex h-10 items-center rounded-full bg-white font-sans text-[15px] font-medium text-ink inset-ring-1 inset-ring-border">
      <span className="sr-only">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} className="h-10 cursor-pointer appearance-none rounded-full bg-transparent pl-3.5 pr-9 outline-none focus-visible:ring-2 focus-visible:ring-secondary">
        {children}
      </select>
      <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-3 h-4 w-4" />
    </label>
  )
}

/** Midnight of today in Lima (UTC−5, no summer time), in ms. */
function startOfLimaDay(now: Date): number {
  const lima = now.getTime() - 5 * 3600000
  return lima - (((lima % 86400000) + 86400000) % 86400000) + 5 * 3600000
}
