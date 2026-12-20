// DISC-31 — the Directorio (concept w-inm «Inmobiliarias en <departamento>», w-x-agents
// «Asesores en <departamento>», w-x-deptmenu, w-x-agents-empty). One page, two tabs,
// alphabetical, from the server's list answer (ACC-10b). Seguir / Siguiendo
// per card (ACC-09). Behind the `directoryWeb` switch (routing in DirectoryRoute).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { AlertCircle, Building2, Check, ChevronDown, MapPin, Search } from 'lucide-react'
import SearchBox, { type SearchResult } from '@/app/components/ui/SearchBox'
import { FOCUS_RING } from '@/app/components/ui/states'
import { CHIP, CHIP_IDLE, CHIP_ON } from '@/app/components/ui/Chip'
import Avatar from '@/app/components/ui/Avatar'
import { useAuthStore } from '@/stores/authStore'
import { useEntrarStore } from '@/app/features/entrar/entrarStore'
import { PeruPlaces } from '@/lib/map/peruPlaces'
import { HOME_DEFAULT_VIEW } from '@/lib/map/myLocation'
import { card as cardUrl, profilePhoto } from '@/lib/imageUrl'
import {
  asesorWhere, followKey, inmLine, operacionesLabel, pageSubtitle, pageTitle,
  type AsesorCard, type DirectoryCard, type DirectoryTab, type InmCard, type ListAnswer, type ListQuery,
} from './directoryModel'
import { listDirectory, readFollowing, searchPeople, setFollow } from './directoryService'
import { peopleRows, withGroups } from './searchRows'
import { PHONE_DIRECTORY_SUBTITLE, phoneInmLine, usePhoneDirectory } from '@/app/features/phoneDirectory/phoneDirectory'

const NEGOCIO_PATH = '/app/inmobiliaria/crear'
const LOAD_FAILED = 'No pudimos cargar el directorio.'
const GRID = 'grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3'
const PILL = 'inline-flex h-12 shrink-0 items-center justify-center gap-1.5 rounded-full px-5 font-sans text-sm font-bold uppercase tracking-[1px] transition-colors'
const PILL_SM = 'inline-flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-full px-4 font-sans text-[13px] font-bold uppercase tracking-[1px] transition-colors'

export function FollowButton({ following, busy, onToggle, name, block, plain }: { following: boolean; busy: boolean; onToggle: () => void; name: string; block?: boolean; plain?: boolean }) {
  const size = block ? 'h-[46px] grow basis-0 text-sm' : plain ? 'px-3.5! tracking-[0.5px]!' : ''
  return following ? (
    <button type="button" onClick={onToggle} disabled={busy} aria-pressed="true" aria-label={`Siguiendo a ${name}`}
      className={`${PILL_SM} ${size} bg-green-soft text-green-d hover:bg-green-soft2 ${FOCUS_RING}`}>
      {!plain && <Check aria-hidden="true" className="h-4 w-4" strokeWidth={2.4} />}Siguiendo
    </button>
  ) : (
    <button type="button" onClick={onToggle} disabled={busy} aria-pressed="false" aria-label={`Seguir a ${name}`}
      className={`${PILL_SM} ${size} border-[1.5px] border-secondary bg-white text-secondary hover:bg-green-soft ${FOCUS_RING}`}>
      Seguir
    </button>
  )
}

interface FollowProps { following: boolean; busy: boolean; onToggle: () => void }

function InmCardView({ c, follow, phone }: { c: InmCard; follow: FollowProps; phone?: boolean }) {
  const where = phone ? phoneInmLine(c) : c.distritos.join(' · ')
  const ops = phone ? '' : operacionesLabel(c.operaciones)
  return (
    <article className="flex flex-col gap-3.5 rounded-card bg-white p-4 shadow-card" data-testid="inm-card">
      <div className="flex items-center gap-3">
        <Link to={c.path} className={`flex min-w-0 flex-1 items-center gap-3 rounded-[12px] ${FOCUS_RING}`}>
          {c.logoKey ? (
            <img src={profilePhoto(c.logoKey)} alt="" className="size-12 shrink-0 rounded-[12px] object-cover" />
          ) : (
            <span aria-hidden="true" className={`flex size-12 shrink-0 items-center justify-center rounded-[12px] font-serif text-[22px] font-normal text-white ${tileTone(c.nombre)}`}>
              {tileInitials(c.nombre)}
            </span>
          )}
          <span className="min-w-0">
            <span className="flex items-center gap-1.5">
              <span className="font-sans text-[17px] font-medium leading-[22px] text-ink [overflow-wrap:anywhere]">{c.nombre}</span>
              {c.verificada && <VerifiedMark />}
            </span>
            {where && <span className={`block leading-5 text-ink-secondary ${phone ? 'truncate text-sm' : 'text-[15px]'}`}>{where}</span>}
          </span>
        </Link>
        <FollowButton {...follow} name={c.nombre} plain={phone} />
      </div>
      {c.portadas.length > 0 && (
        <Link to={c.path} tabIndex={-1} aria-hidden="true" className="grid grid-cols-3 gap-2">
          {[0, 1, 2].map((i) => c.portadas[i]
            ? <img key={i} src={cardUrl(c.portadas[i]!)} alt="" loading="lazy" className="aspect-[4/3] w-full rounded-[10px] object-cover" />
            : <span key={i} className="aspect-[4/3] w-full rounded-[10px] bg-surface-muted" />)}
        </Link>
      )}
      {!phone && (
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm leading-5 text-ink-secondary md:text-[15px]">
          <span className="whitespace-nowrap">{inmLine(c)}</span>
          {ops && <span className="shrink-0">{ops}</span>}
        </div>
      )}
    </article>
  )
}

/** «Al» for one word, «CP» (first and last word) for two or more (the drawn tiles). */
function tileInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean)
  if (words.length < 2) return Array.from(words[0] ?? '').slice(0, 2).map((ch, i) => (i === 0 ? ch.toUpperCase() : ch.toLowerCase())).join('')
  return [words[0]!, words[words.length - 1]!].map((w) => (Array.from(w)[0] ?? '').toUpperCase()).join('')
}
/** Green or ink, the same every time for a name (the drawn tiles use both). */
function tileTone(name: string): string {
  let h = 0
  for (const ch of name) h = (h * 31 + ch.codePointAt(0)!) | 0
  return h % 2 === 0 ? 'bg-secondary' : 'bg-ink'
}

function VerifiedMark() {
  return (
    <svg role="img" aria-label="Verificada" viewBox="0 0 24 24" className="size-[18px] shrink-0 text-secondary" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="9" /><path d="m8 12 3 3 5-6" />
    </svg>
  )
}

function AsesorCardView({ c, follow, phone }: { c: AsesorCard; follow: FollowProps; phone?: boolean }) {
  return (
    <article className={`flex items-center rounded-card bg-white shadow-card ${phone ? 'gap-3 p-3.5' : 'gap-3.5 p-4'}`} data-testid="asesor-card">
      <Link to={c.path} className={`flex min-w-0 flex-1 items-center rounded-[12px] ${phone ? 'gap-3' : 'gap-3.5'} ${FOCUS_RING}`}>
        <Avatar name={c.nombre} photoUrl={c.photoKey ? profilePhoto(c.photoKey) : undefined} size={phone ? 44 : 58} />
        <span className="min-w-0">
          <span className="block font-sans text-[17px] font-medium leading-[22px] text-ink [overflow-wrap:anywhere]">{c.nombre}</span>
          <span className={`block text-[15px] leading-5 text-ink-secondary ${phone ? 'truncate' : ''}`}>{asesorWhere(c)}</span>
        </span>
      </Link>
      <FollowButton {...follow} name={c.nombre} plain={phone} />
    </article>
  )
}

/** B33 / L128: grey shapes where the cards go, no numbers. */
function DirectorySkeleton({ tab, phone }: { tab: DirectoryTab; phone: boolean }) {
  const n = phone ? 3 : 6
  return (
    <div className={GRID} aria-busy="true" data-testid="directory-loading">
      {Array.from({ length: n }, (_, i) => (
        <div key={i} aria-hidden="true" className="flex flex-col gap-3 rounded-card bg-white p-4 shadow-card">
          <div className="flex items-center gap-3">
            <span className={`size-12 shrink-0 bg-surface-muted ${tab === 'asesores' ? 'rounded-full' : 'rounded-[12px]'}`} />
            <span className="flex min-w-0 flex-1 flex-col gap-2"><span className="h-3.5 w-[55%] rounded-md bg-surface-muted" /><span className="h-3 w-[35%] rounded-md bg-surface-muted" /></span>
            {!phone && <span className="h-11 w-24 rounded-full bg-surface-muted" />}
          </div>
          {tab === 'inmobiliarias' && <div className="grid grid-cols-3 gap-2">{[0, 1, 2].map((k) => <span key={k} className="aspect-[4/3] rounded-[10px] bg-surface-muted" />)}</div>}
        </div>
      ))}
    </div>
  )
}

function NegocioTile() {
  return (
    <aside className="flex flex-col items-center justify-center gap-4 rounded-card bg-green-soft px-6 py-10 text-center" data-testid="negocio-tile">
      <h2 className="font-serif text-[24px] font-normal leading-[30px] text-ink">¿Tienes una inmobiliaria?</h2>
      <p className="max-w-[320px] text-base leading-6 text-green-d">Publica gratis y recibe dueños que buscan asesor con Oqupa Negocio.</p>
      <Link to={NEGOCIO_PATH} className={`${PILL} bg-secondary text-white hover:bg-green-d ${FOCUS_RING}`}>Ver Oqupa Negocio</Link>
    </aside>
  )
}

/** A white menu under a chip: a search box over a list, ↑ ↓ Enter Esc (w-x-deptmenu). */
function PlaceMenu({ label, options, selected, onPick, onClose }: {
  label: string; options: { code: string; name: string }[]; selected: string | null; onPick: (code: string) => void; onClose: () => void
}) {
  const [q, setQ] = useState('')
  const [active, setActive] = useState(0)
  const wrap = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const out = (e: MouseEvent) => { if ((e.target as Element).closest?.('[aria-haspopup]')) return; if (wrap.current && !wrap.current.contains(e.target as Node)) onClose() }
    document.addEventListener('mousedown', out)
    return () => document.removeEventListener('mousedown', out)
  }, [onClose])
  const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  const shown = options.filter((o) => fold(o.name).includes(fold(q.trim())))
  return (
    <div ref={wrap} className="fixed inset-x-0 bottom-0 z-40 rounded-t-[18px] bg-white p-3 pb-6 shadow-float md:absolute md:inset-x-auto md:bottom-auto md:left-0 md:top-full md:mt-2 md:w-[300px] md:rounded-[18px] md:p-2.5 md:pb-2.5 md:inset-ring-1 md:inset-ring-border" role="dialog" aria-label={label}>
      <div className="flex h-12 items-center gap-2.5 rounded-[12px] px-3 inset-ring-1 inset-ring-border focus-within:inset-ring-2 focus-within:inset-ring-secondary">
        <Search aria-hidden="true" className="h-[18px] w-[18px] shrink-0 text-secondary" strokeWidth={2} />
        <input
          autoFocus aria-label={label} placeholder={label} value={q}
          onChange={(e) => { setQ(e.target.value); setActive(0) }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(a + 1, shown.length - 1)) }
            else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)) }
            else if (e.key === 'Enter') { e.preventDefault(); const o = shown[active]; if (o) onPick(o.code) }
            else if (e.key === 'Escape') { e.preventDefault(); onClose() }
          }}
          className="min-w-0 flex-1 bg-transparent font-sans text-[15px] text-ink outline-none placeholder:text-ink-tertiary"
        />
      </div>
      <ul role="listbox" aria-label={label} className="mt-1.5 max-h-[340px] overflow-y-auto">
        {shown.map((o, i) => (
          <li key={o.code} role="option" aria-selected={o.code === selected}
            onMouseEnter={() => setActive(i)} onMouseDown={(e) => e.preventDefault()} onClick={() => onPick(o.code)}
            className={`flex h-11 cursor-pointer items-center justify-between rounded-[10px] px-3 font-sans text-[15px] font-medium text-ink ${i === active ? 'bg-surface-muted' : ''}`}>
            {o.name}{o.code === selected && <Check aria-hidden="true" className="h-[18px] w-[18px] text-secondary" strokeWidth={2.4} />}
          </li>
        ))}
        {shown.length === 0 && <li className="px-3 py-3 text-[15px] text-ink-secondary">Sin resultados</li>}
      </ul>
    </div>
  )
}

type Load = { status: 'loading' } | { status: 'error' } | { status: 'ok'; data: ListAnswer }

export default function DirectoryPage() {
  const [params, setParams] = useSearchParams()
  const tab: DirectoryTab = params.get('ver') === 'asesores' ? 'asesores' : 'inmobiliarias'
  // PE-10: the departamento the map opens on (Explorar's own frame), once the names are read; none = all of Peru.
  const [dep, setDep] = useState<string | null | undefined>(undefined)
  const [distrito, setDistrito] = useState<string | null>(null)
  const [operacion, setOperacion] = useState<'venta' | 'alquiler' | null>(null)
  const [verificada, setVerificada] = useState(false)
  const [independientes, setIndependientes] = useState(false)
  const [menu, setMenu] = useState<'dep' | 'distrito' | null>(null)
  const [places, setPlaces] = useState<PeruPlaces | null>(null)
  const [load, setLoad] = useState<Load>({ status: 'loading' })
  const [more, setMore] = useState<DirectoryCard[]>([])
  const [next, setNext] = useState<{ siguiente: string | null; restantes: number }>({ siguiente: null, restantes: 0 })
  const [loadingMore, setLoadingMore] = useState(false)
  const [counts, setCounts] = useState<{ inmobiliarias: number; asesores: number } | null>(null)
  const [followed, setFollowed] = useState<Set<string>>(new Set())
  const [busy, setBusy] = useState<string | null>(null)
  const [note, setNote] = useState<string | null>(null)
  const ticket = useRef(0)
  const [attempt, setAttempt] = useState(0)
  const uid = useAuthStore((s) => s.firebaseUser?.uid ?? null)
  const openEntrar = useEntrarStore((s) => s.openEntrar)
  // VAR-16: the drawn phone page (m-w-inm), behind `phoneDirectory`.
  const phone = usePhoneDirectory()

  useEffect(() => { document.title = 'Directorio - Oqupa' }, [])
  useEffect(() => {
    void PeruPlaces.load().then(
      (p) => { setPlaces(p); setDep((d) => (d === undefined ? p.departmentsAround(HOME_DEFAULT_VIEW.lat, HOME_DEFAULT_VIEW.lng)[0] ?? null : d)) },
      () => setDep((d) => (d === undefined ? null : d)),
    )
  }, [])
  useEffect(() => {
    if (!uid) { setFollowed(new Set()); return }
    let live = true
    void readFollowing(uid).then((k) => { if (live) setFollowed(k) })
    return () => { live = false }
  }, [uid])

  const query: ListQuery = useMemo(() => ({
    tab, ...(dep ? { departamento: dep } : {}), ...(distrito ? { distrito } : {}),
    ...(operacion ? { operacion } : {}), ...(verificada ? { verificada: true } : {}), ...(independientes ? { independientes: true } : {}),
  }), [tab, dep, distrito, operacion, verificada, independientes])

  useEffect(() => {
    if (dep === undefined) return
    const mine = ++ticket.current
    setLoad({ status: 'loading' }); setMore([])
    listDirectory(query).then(
      (data) => {
        if (mine !== ticket.current) return
        setLoad({ status: 'ok', data }); setCounts(data.totales); setNext({ siguiente: data.siguiente, restantes: data.restantes })
      },
      () => { if (mine === ticket.current) setLoad({ status: 'error' }) },
    )
  }, [query, dep, attempt])

  const loadMore = useCallback(() => {
    if (!next.siguiente || loadingMore) return
    const mine = ticket.current
    setLoadingMore(true)
    listDirectory(query, next.siguiente).then(
      (data) => {
        if (mine !== ticket.current) return
        setMore((m) => [...m, ...data.items]); setNext({ siguiente: data.siguiente, restantes: data.restantes })
      },
      () => { if (mine === ticket.current) setNote(LOAD_FAILED) },
    ).finally(() => setLoadingMore(false))
  }, [next.siguiente, loadingMore, query])

  const toggleFollow = async (c: DirectoryCard) => {
    if (!uid) { openEntrar(); return }
    const key = followKey(c)
    const was = followed.has(key)
    setBusy(key); setNote(null)
    setFollowed((s) => { const n = new Set(s); if (was) n.delete(key); else n.add(key); return n })
    const out = await setFollow(uid, c, !was)
    if (!out.ok) {
      setFollowed((s) => { const n = new Set(s); if (was) n.add(key); else n.delete(key); return n })
      setNote(out.message)
    }
    setBusy(null)
  }

  const depName = (dep && places?.departmentName(dep)) || ''
  const depOptions = useMemo(() => {
    if (!places) return []
    // B30: the chosen department leads the list, ticked; the rest are alphabetical.
    return places.departmentCodes.map((code) => ({ code, name: places.departmentName(code) ?? code }))
      .sort((a, b) => (a.code === dep ? -1 : b.code === dep ? 1 : a.name.localeCompare(b.name, 'es')))
  }, [places, dep])
  const distOptions = useMemo(() => {
    if (!places || !dep) return []
    return places.provincesOf(dep).flatMap((p) => places.districtsOf(p))
      .map((code) => ({ code, name: places.districtName(code) ?? code })).sort((a, b) => a.name.localeCompare(b.name, 'es'))
  }, [places, dep])
  const distName = distrito ? places?.districtName(distrito) ?? 'Distrito' : 'Distrito'

  const items = load.status === 'ok' ? [...load.data.items, ...more] : []
  const empty = load.status === 'ok' && items.length === 0
  const setTab = (t: DirectoryTab) => { setMenu(null); setParams(t === 'asesores' ? { ver: 'asesores' } : {}, { replace: true }) }
  const pickDep = (code: string) => { setDep(code); setDistrito(null); setMenu(null) }

  // The one search, here: a zone narrows the list to its district, a person opens the page.
  const paths = useRef(new Map<string, string>())
  const search = useCallback(async (q: string): Promise<SearchResult[]> => {
    const [zones, found] = await Promise.all([
      PeruPlaces.load().then((p) => p.search(q, 4)).catch(() => []),
      searchPeople(q).catch(() => []),
    ])
    const people = peopleRows(found)
    paths.current = people.paths
    const rows: SearchResult[] = zones.map((z) => ({ id: `d:${z.code}`, kind: 'zone', title: z.district.distrito, subtitle: `Distrito · ${z.district.provincia}, ${z.district.departamento}` }))
    return withGroups(rows, people.rows)
  }, [])
  const openRow = (r: SearchResult) => {
    if (r.id.startsWith('d:')) { const code = r.id.slice(2); setDep(code.slice(0, 4)); setDistrito(code); return }
    const to = paths.current.get(r.id)
    if (to) window.location.assign(to)
  }

  const chip = (on: boolean) => `${CHIP} ${FOCUS_RING} ${on ? CHIP_ON : CHIP_IDLE}`
  const followFor = (c: DirectoryCard): FollowProps => ({ following: followed.has(followKey(c)), busy: busy === followKey(c), onToggle: () => void toggleFollow(c) })

  return (
    <main className="mx-auto w-full max-w-[1280px] flex-1 bg-cream px-4 pb-16 pt-24 md:px-8 lg:px-12 lg:pt-28" data-testid="directory-page">
      {!phone && <SearchBox recents={[]} search={search} onOpen={openRow} onOpenAll={(q) => { void search(q).then((r) => r[0] && openRow(r[0])) }} keyHint className="mb-6 max-w-[520px]" />}
      <h1 className="font-serif text-[28px] font-normal leading-9 text-ink md:text-[44px] md:leading-[52px]">{pageTitle(tab, depName || 'Perú')}</h1>
      <p className="mt-1.5 text-base leading-6 text-ink-secondary md:text-[17px]">{phone && tab === 'inmobiliarias' ? PHONE_DIRECTORY_SUBTITLE : pageSubtitle(tab)}</p>

      <div className="mt-6 flex flex-wrap items-center gap-2.5 md:gap-3">
        <div role="tablist" aria-label="Directorio" className="flex w-full rounded-full bg-surface-muted p-1 md:w-auto">
          {(['inmobiliarias', 'asesores'] as const).map((t) => (
            <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)}
              className={`h-10 flex-1 rounded-full px-5 font-sans md:flex-none text-[15px] font-medium ${FOCUS_RING} ${tab === t ? 'bg-white text-ink shadow-card' : 'text-ink-secondary'}`}>
              {t === 'inmobiliarias' ? 'Inmobiliarias' : 'Asesores'}{counts ? ` · ${counts[t]}` : ''}
            </button>
          ))}
        </div>
        {load.status !== 'ok' && counts === null ? (
          <div className="flex items-center gap-2.5" aria-hidden="true" data-testid="chips-skeleton"><span className="h-11 w-24 rounded-full bg-surface-muted" /><span className="h-11 w-24 rounded-full bg-surface-muted" /></div>
        ) : (
        <div className="-mx-4 flex min-w-0 flex-1 items-center gap-2.5 overflow-x-auto px-4 pb-1 md:mx-0 md:overflow-visible md:px-0 md:pb-0">
          <div className="relative shrink-0">
            <button type="button" aria-haspopup="dialog" aria-expanded={menu === 'dep'} onClick={() => setMenu(menu === 'dep' ? null : 'dep')} className={chip(menu === 'dep')}>
              <MapPin aria-hidden="true" className="h-4 w-4" strokeWidth={2} />{depName || 'Perú'}<ChevronDown aria-hidden="true" className="h-4 w-4" strokeWidth={2} />
            </button>
            {menu === 'dep' && <PlaceMenu label="Busca un departamento" options={depOptions} selected={dep ?? null} onPick={pickDep} onClose={() => setMenu(null)} />}
          </div>
          {tab === 'inmobiliarias' ? (
            <>
              <button type="button" aria-pressed={!operacion} onClick={() => setOperacion(null)} className={chip(!operacion)}>Todas</button>
              <button type="button" aria-pressed={operacion === 'venta'} onClick={() => setOperacion(operacion === 'venta' ? null : 'venta')} className={chip(operacion === 'venta')}>Venta</button>
              <button type="button" aria-pressed={operacion === 'alquiler'} onClick={() => setOperacion(operacion === 'alquiler' ? null : 'alquiler')} className={chip(operacion === 'alquiler')}>Alquiler</button>
            </>
          ) : (
            <>
              <button type="button" aria-pressed={!independientes} onClick={() => setIndependientes(false)} className={chip(!independientes)}>Todos</button>
              <button type="button" aria-pressed={independientes} onClick={() => setIndependientes(!independientes)} className={chip(independientes)}>Independientes</button>
            </>
          )}
          <div className="relative shrink-0">
            <button type="button" aria-haspopup="dialog" aria-expanded={menu === 'distrito'} disabled={distOptions.length === 0 || empty}
              onClick={() => setMenu(menu === 'distrito' ? null : 'distrito')}
              className={`${chip(menu === 'distrito' || distrito !== null)} disabled:opacity-45`}>
              {distName}<ChevronDown aria-hidden="true" className="h-4 w-4" strokeWidth={2} />
            </button>
            {menu === 'distrito' && (
              <PlaceMenu label="Busca un distrito" options={distOptions} selected={distrito}
                onPick={(code) => { setDistrito(distrito === code ? null : code); setMenu(null) }} onClose={() => setMenu(null)} />
            )}
          </div>
          {tab === 'inmobiliarias' && (
            <button type="button" aria-pressed={verificada} onClick={() => setVerificada(!verificada)} className={chip(verificada)}>Verificada</button>
          )}
        </div>
        )}
      </div>

      {note && <p role="alert" className="mt-4 text-[15px] leading-5 text-error-strong">{note}</p>}

      <div className="mt-6">
        {load.status === 'loading' && <DirectorySkeleton tab={tab} phone={phone} />}
        {load.status === 'error' && (
          <div role="alert" className="flex items-center gap-3 rounded-card bg-white p-3.5 shadow-card">
            <span aria-hidden="true" className="flex size-8 shrink-0 items-center justify-center rounded-[10px] bg-red-soft text-error-strong"><AlertCircle className="size-[18px]" strokeWidth={2} /></span>
            <p className="min-w-0 flex-1 text-[15px] text-ink">{LOAD_FAILED}</p>
            <button type="button" onClick={() => setAttempt((n) => n + 1)}
              className={`${PILL_SM} border-[1.5px] border-secondary bg-white text-secondary hover:bg-green-soft ${FOCUS_RING}`}>Reintentar</button>
          </div>
        )}
        {empty && phone && tab === 'inmobiliarias' && (
          <div className="flex flex-col items-center gap-2 px-4 pt-14 text-center" data-testid="directory-empty">
            <span aria-hidden="true" className="mb-2 flex size-14 items-center justify-center rounded-full bg-green-soft text-secondary"><Building2 className="size-6" strokeWidth={2} /></span>
            <p className="font-serif text-[22px] font-normal leading-7 text-ink">{`Aún no hay inmobiliarias en ${depName}`}</p>
            <p className="text-[15px] leading-5 text-ink-secondary">Cambia de departamento para ver las de otros lugares.</p>
          </div>
        )}
        {empty && !(phone && tab === 'inmobiliarias') && (
          <div className="flex items-center gap-2.5 pt-2" data-testid="directory-empty">
            <MapPin aria-hidden="true" className="h-5 w-5 text-secondary" strokeWidth={2} />
            <p className="text-base text-ink">{tab === 'asesores' ? `Aún no hay asesores en ${depName}.` : `Aún no hay inmobiliarias en ${depName}.`}</p>
          </div>
        )}
        {load.status === 'ok' && (items.length > 0 || tab === 'inmobiliarias') && !empty && (
          <ul className={`${GRID} list-none`}>
            {items.map((c) => (
              <li key={`${c.kind}:${c.id}`} className="contents">
                {c.kind === 'inmobiliaria' ? <InmCardView c={c} follow={followFor(c)} phone={phone} /> : <AsesorCardView c={c} follow={followFor(c)} phone={phone} />}
              </li>
            ))}
            {tab === 'inmobiliarias' && !phone && <li className="contents"><NegocioTile /></li>}
          </ul>
        )}
        {load.status === 'ok' && next.siguiente && next.restantes > 0 && (
          <div className="mt-8 flex justify-center">
            <button type="button" onClick={loadMore} disabled={loadingMore}
              className={`${PILL} h-[54px] border-[1.5px] border-secondary bg-transparent px-8 text-secondary hover:bg-green-soft ${FOCUS_RING}`}>
              {tab === 'inmobiliarias' ? `Ver más inmobiliarias (${next.restantes})` : `Ver más asesores (${next.restantes})`}
            </button>
          </div>
        )}
      </div>
    </main>
  )
}
