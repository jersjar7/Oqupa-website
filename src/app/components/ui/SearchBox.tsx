import { Fragment, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Building2, Clock, MapPin, Search, User, WifiOff } from 'lucide-react'
import { useDelayedFlag } from './states'

export interface SearchResult {
  id: string
  kind: 'zone' | 'agency' | 'agent'
  title: string
  /** "Piura · 34 propiedades", "Inmobiliaria". */
  subtitle?: string
  /** DISC-31 (w-search): a heading over the first row of a group, «Zonas» / «Inmobiliarias y asesores». */
  group?: string
}

/** Suggestions refresh this long after the last key (board b-w-search). */
export const SEARCH_DEBOUNCE_MS = 200

interface SearchBoxProps {
  /** Shown on focus with an empty box, and when offline. */
  recents: SearchResult[]
  search: (query: string) => Promise<SearchResult[]>
  /** A row was chosen: a zone moves the map, an agency/asesor opens its profile. */
  onOpen: (r: SearchResult) => void
  /** Enter with no row highlighted: every match. */
  onOpenAll: (query: string) => void
  offline?: boolean
  className?: string
  /** /components page: start with this text and the panel open. */
  initialQuery?: string
  defaultOpen?: boolean
  inline?: boolean
  /** The box's hint; DISC-02's Explorar finds places only until DISC-31. */
  placeholder?: string
  /** 'floating': white with a shadow, over the map (DISC-02's phone). */
  surface?: 'muted' | 'floating'
  /** DISC-31: the highlighted row says «Enter ↵» (the drawn keyboard hint) instead of the bare arrow. */
  keyHint?: boolean
}

const fold = (s: string) => Array.from(s, (c) => c.normalize('NFD')[0]!.toLowerCase()).join('')

/** The title with the letters that match the query in bold (start of a word first). */
export function highlightMatch(title: string, query: string): ReactNode {
  const q = fold(query.trim())
  if (!q) return title
  const t = fold(title)
  let at = -1
  for (let i = t.indexOf(q); i >= 0; i = t.indexOf(q, i + 1)) {
    if (i === 0 || /[\s\-'(]/.test(t[i - 1]!)) { at = i; break }
  }
  if (at < 0) at = t.indexOf(q)
  if (at < 0) return title
  return <>{title.slice(0, at)}<b className="font-bold">{title.slice(at, at + q.length)}</b>{title.slice(at + q.length)}</>
}

const KIND_ICON = { zone: MapPin, agency: Building2, agent: User } as const

/**
 * The search in the top bar (UI-03, board b-w-search): zones, inmobiliarias
 * and asesores. Focus shows the recents; typing asks for suggestions 200 ms
 * after the last key; grey rows appear only after 300 ms of waiting (never a
 * spinner). ↑ ↓ move, Enter opens the highlighted row (or every match when
 * none is), Esc closes and keeps the text, a click outside closes. The map
 * behind never moves until a result is chosen (the caller's onOpen).
 */
export default function SearchBox({
  recents, search, onOpen, onOpenAll, offline = false, className = '',
  initialQuery = '', defaultOpen = false, inline = false, placeholder = 'Zona, inmobiliaria o asesor', surface = 'muted', keyHint = false,
}: SearchBoxProps) {
  const id = useId()
  const listId = `${id}-list`
  const [query, setQuery] = useState(initialQuery)
  const [open, setOpen] = useState(defaultOpen)
  const [active, setActive] = useState(-1)
  const [results, setResults] = useState<SearchResult[] | null>(null)
  const [waiting, setWaiting] = useState(false)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const wrapRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const latest = useRef(0)
  const showSkeleton = useDelayedFlag(waiting)
  // Any answer still on its way is for a text no longer in the box.
  const forgetPending = () => { latest.current++ }

  const q = query.trim()
  const searching = q !== '' && !offline

  useEffect(() => {
    // A new text (or leaving) makes every answer still on its way stale at
    // once — not only when the next request goes out 200 ms later.
    const ticket = ++latest.current
    setFailed(false)
    if (!searching) {
      setResults(null)
      setWaiting(false)
      return
    }
    setWaiting(true)
    const t = setTimeout(() => {
      search(q).then(
        (r) => { if (ticket === latest.current) { setResults(r); setWaiting(false); if (keyHint && r.length > 0) setActive(0) } },
        () => { if (ticket === latest.current) { setResults(null); setFailed(true); setWaiting(false) } },
      )
    }, SEARCH_DEBOUNCE_MS)
    return () => { clearTimeout(t); forgetPending() }
    // `search` is the caller's function; a new identity must not re-ask.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, searching, attempt])

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) close()
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [open])

  const rows: SearchResult[] = !searching ? recents : waiting ? [] : results ?? []
  const showRecents = !searching
  // Nothing to show (no recents, nothing typed): the panel stays shut.
  const hasPanel = offline || searching || recents.length > 0
  const shown = open && hasPanel
  const close = () => { setOpen(false); setActive(-1) }
  const choose = (r: SearchResult) => { close(); onOpen(r) }

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      if (!shown) { setOpen(true); return }
      if (!rows.length) return
      const step = e.key === 'ArrowDown' ? 1 : -1
      setActive((a) => (a < 0 && step < 0 ? rows.length - 1 : (a + step + rows.length) % rows.length))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      const r = rows[active]
      if (shown && r) choose(r)
      else if (q) { close(); onOpenAll(q) }
    } else if (e.key === 'Escape') {
      // Esc keeps the text: without this a type=search box clears itself
      // on the second Esc.
      e.preventDefault()
      if (shown) close()
    }
  }

  const row = (r: SearchResult, i: number) => {
    const Icon = showRecents ? Clock : KIND_ICON[r.kind]
    const on = i === active
    const heading = !showRecents && r.group && r.group !== rows[i - 1]?.group ? r.group : null
    return (
      <Fragment key={r.id}>
      {heading && (
        <li role="presentation" className={`px-2.5 pb-1 font-sans text-sm font-medium uppercase tracking-[0.6px] text-ink-secondary ${i > 0 ? 'mt-2 border-t border-border pt-3' : 'pt-1.5'}`}>{heading}</li>
      )}
      <li
        id={`${id}-opt-${i}`}
        role="option"
        aria-selected={on}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => choose(r)}
        onMouseEnter={() => setActive(i)}
        className={`flex cursor-pointer items-center gap-3 rounded-[12px] px-2.5 py-2 ${on ? 'bg-surface-muted' : ''}`}
      >
        <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-green-soft text-secondary">
          <Icon className="h-[18px] w-[18px]" strokeWidth={2} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-sans text-base leading-[21px] text-ink">{showRecents ? r.title : highlightMatch(r.title, q)}</span>
          {r.subtitle && <span className="line-clamp-2 break-words text-[15px] leading-5 text-ink-secondary">{r.subtitle}</span>}
        </span>
        {on && <span aria-hidden="true" className="text-[15px] text-ink-secondary">{keyHint ? 'Enter ↵' : '↵'}</span>}
      </li>
      </Fragment>
    )
  }

  return (
    <div
      ref={wrapRef}
      // Focus leaving the whole search (from the box or from Reintentar)
      // closes it; moving inside it does not.
      onBlur={(e) => { if (!wrapRef.current?.contains(e.relatedTarget as Node | null)) close() }}
      className={`relative w-full max-w-[520px] ${className}`}
    >
      <div
        className={`flex h-[46px] items-center gap-2.5 rounded-full px-4 transition-colors ${
          shown ? 'bg-white inset-ring-2 inset-ring-secondary' : surface === 'floating' ? 'bg-white shadow-float' : 'bg-surface-muted'
        }`}
      >
        <Search aria-hidden="true" className="h-[19px] w-[19px] shrink-0 text-secondary" strokeWidth={2} />
        <input
          type="search"
          role="combobox"
          aria-label="Buscar"
          aria-expanded={shown}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={shown && active >= 0 && rows[active] ? `${id}-opt-${active}` : undefined}
          placeholder={placeholder}
          value={query}
          ref={inputRef}
          onFocus={() => setOpen(true)}
          onChange={(e) => { setQuery(e.target.value); setActive(-1); setOpen(true) }}
          onKeyDown={onKeyDown}
          className="h-full min-w-0 flex-1 bg-transparent font-sans text-base text-ink outline-none placeholder:text-ink-tertiary [&::-webkit-search-cancel-button]:hidden"
        />
      </div>
      {shown && (
        <div
          // A press anywhere in the panel (padding, headings, Reintentar) keeps
          // focus in the box. Safari does not focus a tapped button, so the
          // box would blur with nowhere to go and close the panel first.
          onMouseDown={(e) => e.preventDefault()}
          className={`${inline ? 'relative' : 'absolute left-0 right-0 top-full z-50'} mt-2 rounded-[16px] bg-white p-2 shadow-float inset-ring-1 inset-ring-border`}>
          {offline && (
            <p className="flex items-center gap-2.5 px-2.5 py-1.5 text-[15px] leading-5 text-ink-secondary">
              <WifiOff aria-hidden="true" className="h-[18px] w-[18px] shrink-0" />Sin conexión. Estos son tus recientes.
            </p>
          )}
          {showRecents && !offline && recents.length > 0 && (
            <p className="px-2.5 py-1.5 font-sans text-sm font-medium uppercase tracking-[0.6px] text-ink-secondary">Recientes</p>
          )}
          {searching && showSkeleton && (
            <div data-skeleton="" aria-hidden="true">
              {[0, 1].map((k) => (
                <div key={k} className="flex items-center gap-3 px-2.5 py-2">
                  <span className="size-9 rounded-[10px] bg-surface-strong" />
                  <span className="flex flex-1 flex-col gap-1.5">
                    <span className="h-3 w-[70%] rounded-md bg-surface-strong" />
                    <span className="h-2.5 w-[45%] rounded-md bg-surface-strong opacity-60" />
                  </span>
                </div>
              ))}
            </div>
          )}
          {searching && !waiting && failed && (
            <div className="flex items-center justify-between gap-3 p-2.5">
              <p className="text-[15px] leading-5 text-ink">No se pudo buscar</p>
              <button
                type="button"
                onClick={() => { setAttempt((n) => n + 1); inputRef.current?.focus() }}
                className="shrink-0 cursor-pointer rounded font-sans text-[15px] font-medium text-secondary underline underline-offset-[3px] hover:text-green-d focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-secondary"
              >
                Reintentar
              </button>
            </div>
          )}
          {searching && !waiting && results !== null && results.length === 0 && (
            <div className="p-2.5">
              <p className="font-serif text-[19px] font-normal leading-[25px] text-ink">{`Sin resultados para «${q}»`}</p>
              <p className="mt-1 text-[15px] leading-5 text-ink-secondary">Busca por el nombre del distrito o de la urbanización.</p>
            </div>
          )}
          <ul id={listId} role="listbox" aria-label="Sugerencias" className="flex flex-col gap-0.5">
            {rows.map(row)}
          </ul>
        </div>
      )}
    </div>
  )
}
