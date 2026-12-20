// VAR-16 — Buscar as its own page on a phone (concept m-w-search): ← and the
// box at the top, «Zonas» first, then «Inmobiliarias y asesores». Choosing a
// zone opens Explorar on it (the map moves there); choosing a person opens
// their page. The same two searches Explorar's box runs. Off, or on a
// computer, there is no such page: the address goes to Explorar.
import { Fragment, useCallback, useEffect, useRef, useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { AlertCircle, ArrowLeft, Building2, MapPin, SearchX, User, X } from 'lucide-react'
import { useCapabilitySwitch, useCapabilitySwitchState } from '@/lib/capabilitySwitches'
import { usePhoneWidth } from '@/app/components/shell/phoneShell'
import Avatar from '@/app/components/ui/Avatar'
import { FOCUS_RING } from '@/app/components/ui/states'
import { highlightMatch, SEARCH_DEBOUNCE_MS, type SearchResult } from '@/app/components/ui/SearchBox'
import { searchPlaces, type PlaceHit } from '@/components/explore/explorar/placeSearch'
import { searchPeople } from '@/app/features/directory/directoryService'
import { peopleRows, withGroups } from '@/app/features/directory/searchRows'
import { DistrictResolver } from '@/lib/map/districtResolver'
import { PERU_WIDE_SWITCH } from '@/lib/map/peruFence'
import { PeruPlaces } from '@/lib/map/peruPlaces'
import { BUSCAR_WORDS, PHONE_DIRECTORY_SWITCH, type ZoneFocus } from './phoneDirectory'

const TOKEN = (import.meta.env.VITE_MAPBOX_ACCESS_TOKEN as string | undefined) ?? ''

const ICON = { zone: MapPin, agency: Building2, agent: User } as const

/** What Explorar needs to move to a chosen zone. */
export async function focusFor(hit: PlaceHit): Promise<ZoneFocus | null> {
  if (hit.kind === 'point') return { focusLat: hit.lat, focusLng: hit.lng }
  if (hit.box) return { focusBox: hit.box }
  try {
    const box = (await DistrictResolver.load()).boundsOf(hit.district)
    return box ? { focusBox: box } : null
  } catch {
    return null
  }
}

function Row({ r, q, active, onPick }: { r: SearchResult; q: string; active: boolean; onPick: () => void }) {
  const Icon = ICON[r.kind]
  return (
    <li role="option" aria-selected={active}>
      <button type="button" onClick={onPick} className={`flex w-full items-center gap-3 rounded-[12px] px-2.5 py-2 text-left ${active ? 'bg-surface-muted' : ''} ${FOCUS_RING}`}>
        {r.kind === 'zone' ? (
          <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-[12px] bg-green-soft text-secondary">
            <Icon className="size-5" strokeWidth={2} />
          </span>
        ) : (
          <Avatar name={r.title} size={40} square={r.kind === 'agency'} className="font-serif" />
        )}
        <span className="min-w-0 flex-1">
          <span className="block truncate font-sans text-[17px] font-medium leading-6 text-ink">{highlightMatch(r.title, q)}</span>
          {r.subtitle && <span className="block truncate text-[15px] leading-5 text-ink-secondary">{r.subtitle}</span>}
        </span>
      </button>
    </li>
  )
}

function Buscar() {
  const navigate = useNavigate()
  const peruWide = useCapabilitySwitch(PERU_WIDE_SWITCH)
  const [query, setQuery] = useState('')
  const [rows, setRows] = useState<SearchResult[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [active, setActive] = useState(-1)
  const hits = useRef(new Map<string, PlaceHit>())
  const paths = useRef(new Map<string, string>())
  const ticket = useRef(0)
  const q = query.trim()

  useEffect(() => { document.title = 'Buscar - Oqupa' }, [])
  useEffect(() => {
    const mine = ++ticket.current
    setFailed(false)
    if (!q) { setRows(null); setActive(-1); return }
    const t = setTimeout(async () => {
      try {
        const national = peruWide ? await PeruPlaces.load().catch(() => undefined) : undefined
        const [placed, found] = await Promise.all([searchPlaces(q, { token: TOKEN, national }), searchPeople(q).catch(() => [])])
        if (mine !== ticket.current) return
        hits.current = placed.hits
        const people = peopleRows(found)
        paths.current = people.paths
        const all = withGroups(placed.results, people.rows)
        setRows(all); setActive(-1)
      } catch {
        if (mine === ticket.current) { setRows(null); setFailed(true) }
      }
    }, SEARCH_DEBOUNCE_MS)
    return () => clearTimeout(t)
  }, [q, peruWide, attempt])

  const back = useCallback(() => navigate('/explorar'), [navigate])
  const pick = useCallback(async (r: SearchResult) => {
    const page = paths.current.get(r.id)
    if (page) { navigate(page); return }
    const hit = hits.current.get(r.id)
    if (!hit) return
    const focus = await focusFor(hit)
    navigate('/explorar', { state: focus ?? {} })
  }, [navigate])

  let lastGroup: string | undefined
  return (
    <div className="fixed inset-0 z-[60] flex flex-col bg-white" data-testid="buscar-page">
      <div className="flex h-16 shrink-0 items-center gap-2 border-b border-border bg-white pl-1.5 pr-3">
        <button type="button" onClick={back} aria-label={BUSCAR_WORDS.back} className={`flex size-11 items-center justify-center rounded-full text-ink ${FOCUS_RING}`}>
          <ArrowLeft aria-hidden="true" className="size-[22px]" />
        </button>
        <div className="flex h-[46px] min-w-0 flex-1 items-center gap-2 rounded-full px-4 inset-ring-2 inset-ring-secondary">
          <input
            autoFocus type="text" inputMode="search" enterKeyHint="search" aria-label="Buscar" placeholder={BUSCAR_WORDS.placeholder} value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault()
                const n = rows?.length ?? 0
                if (n) setActive((a) => (e.key === 'ArrowDown' ? Math.min(a + 1, n - 1) : Math.max(a - 1, 0)))
              } else if (e.key === 'Enter') { e.preventDefault(); const r = rows?.[active >= 0 ? active : 0]; if (r) void pick(r) }
            }}
            className="min-w-0 flex-1 bg-transparent font-sans text-base text-ink outline-none placeholder:text-ink-tertiary"
          />
          {query && (
            <button type="button" aria-label={BUSCAR_WORDS.clear} onClick={() => setQuery('')} className={`flex size-8 shrink-0 items-center justify-center rounded-full text-ink-secondary ${FOCUS_RING}`}>
              <X aria-hidden="true" className="size-[18px]" />
            </button>
          )}
        </div>
      </div>
      <div className="flex-1 overflow-y-auto px-2 pb-6 pt-1">
        {failed && (
          <div role="alert" className="flex flex-col items-center gap-3 px-6 pt-12 text-center">
            <span aria-hidden="true" className="flex size-12 items-center justify-center rounded-full bg-green-soft text-secondary"><AlertCircle className="size-5" strokeWidth={2} /></span>
            <p className="text-[15px] leading-5 text-ink">No se pudo buscar.</p>
            <button type="button" onClick={() => setAttempt((n) => n + 1)}
              className={`inline-flex h-10 items-center rounded-full border-[1.5px] border-secondary bg-white px-5 font-sans text-[13px] font-bold uppercase tracking-[1px] text-secondary ${FOCUS_RING}`}>Reintentar</button>
          </div>
        )}
        {q && rows !== null && rows.length === 0 && (
          <div className="flex flex-col items-center gap-2 px-6 pt-12 text-center">
            <span aria-hidden="true" className="mb-1 flex size-12 items-center justify-center rounded-full bg-green-soft text-secondary"><SearchX className="size-5" strokeWidth={2} /></span>
            <p className="font-serif text-[19px] font-normal leading-[25px] text-ink">{`Sin resultados para «${q}»`}</p>
            <p className="text-[15px] leading-5 text-ink-secondary">Prueba con otro distrito, una urbanización o el nombre de una inmobiliaria.</p>
          </div>
        )}
        {rows && rows.length > 0 && (
          <ul role="listbox" aria-label="Sugerencias">
            {rows.map((r, i) => {
              const heading = r.group && r.group !== lastGroup ? r.group : null
              lastGroup = r.group
              return (
                <Fragment key={r.id}>
                  {heading && <li role="presentation" className="px-2.5 pb-0.5 pt-3 font-sans text-sm font-medium uppercase tracking-[0.6px] text-ink-secondary">{heading}</li>}
                  <Row r={r} q={q} active={i === active} onPick={() => void pick(r)} />
                </Fragment>
              )
            })}
          </ul>
        )}
      </div>
    </div>
  )
}

export default function BuscarPage() {
  const on = useCapabilitySwitchState(PHONE_DIRECTORY_SWITCH)
  const phone = usePhoneWidth()
  if (on === 'loading') return null
  if (!on || !phone) return <Navigate to="/explorar" replace />
  return <Buscar />
}
