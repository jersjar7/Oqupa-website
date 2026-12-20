// NEG-05 — the page an owner opens from WhatsApp: oqupa.com/informe/<reportId>.
// No app, no account: the link itself is the key (platform spec 04 §4).
// Concept screens m-w-report (numbers), m-w-report-2 (further down) and
// m-w-report-off (no longer available). The numbers reuse PUB-10's components.
//
// Page duties (spec 04 §4.2, review round 1):
// - the "#<senderKey>" the sender's app adds is removed from the address at
//   once, so a link copied from the address bar never carries it;
// - an open is told to the server only after a moment on screen, with the
//   listing counter's device id; the server decides whether it counts;
// - once the server says "this is the sender", a cookie remembers it and later
//   opens say senderDevice: true;
// - never indexed (meta robots here, X-Robots-Tag in firebase.json), and
//   Google Analytics / Meta never see the address (lib/privatePaths.ts);
// - no link to the listing (the server sends no listing id), so no link can
//   carry an owner_report tag; no WhatsApp button (decided 2026-12-12: only a
//   business number the sender chose to show, which the server does not send);
// - nothing that has no data is shown, and no measuring gap is explained to
//   the owner (design review 2026-12-12): an unrecorded WhatsApp count, too few
//   places or no zone price leave their tile or block out. The one exception is
//   map searches, which read "Necesitamos más datos" until PUB-38 (spec 04 §4.2,
//   decided 2026-12-12);
// - a slim footer (logo and one line), not the site's marketing footer.

import { useCapabilitySwitch } from '@/lib/capabilitySwitches'
import { PERU_WIDE_SWITCH } from '@/lib/map/peruFence'
import { usePlaceNames } from '@/app/features/analytics/usePlaceNames'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { FileClock, Ruler, Search } from 'lucide-react'
import logo from '@/assets/images/Oqupa_FullLogo_multicolor.webp'
import Avatar from '@/app/components/ui/Avatar'
import EmptyState from '@/app/components/ui/EmptyState'
import { useDelayedFlag } from '@/app/components/ui/states'
import { OpensByDay, TotalsCards } from '@/app/features/analytics/components/ListingNumbers'
import type { Block, Series } from '@/app/features/analytics/types'
import { fmt, pronoun } from '@/app/features/analytics/words'
import { setPrivatePage } from '@/lib/analyticsSuppression'
import { takeReportFragment } from '@/lib/privatePaths'
import { getOrCreateClientId } from '@/lib/clientId'
import { fetchOwnerReport, recordOwnerReportOpen } from './ownerReportService'
import {
  askAgainLine, hasSenderCookie, knownPlacesLine, markLines, parseReportId, periodLine, placeRows, preparedByLine,
  propertyTypeOfTitle, rangeLine, reportLabel, senderCookie, senderKeyFromHash, updatedLine, watchLine, zoneLines,
} from './report'
import type { OwnerReportOk, PreparedBy } from './types'

/** How long the report must be on screen before an open is told to the server. */
export const OPEN_AFTER_MS = 3_000

const CARD = 'min-w-0 rounded-[20px] border border-border bg-white shadow-light'
const COLUMN = 'mx-auto w-full max-w-[1040px] px-4 sm:px-6'

type State =
  | { kind: 'loading' }
  | { kind: 'ok'; data: OwnerReportOk }
  | { kind: 'unavailable'; preparedBy: PreparedBy | null }
  | { kind: 'error' }

/**
 * Removes the fragment at once and hands back the sender key it held, if any.
 * Also when the key arrives without a page load (the same link with the key
 * opened in a tab that already shows the report: only the fragment changes).
 */
function useSenderKey(): string | null {
  // main.tsx already took the fragment off on a page load (before this page's code arrived).
  const [key, setKey] = useState<string | null>(() => senderKeyFromHash(takeReportFragment() ?? window.location.hash))
  useLayoutEffect(() => {
    const strip = () => {
      if (window.location.hash) {
        window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search)
      }
    }
    strip()
    const onHash = () => {
      const k = senderKeyFromHash(window.location.hash)
      strip()
      if (k) setKey(k)
    }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])
  return key
}

/** noindex, and Google Analytics / Meta off, while the report is on screen. */
function usePrivatePage(title: string) {
  useLayoutEffect(() => {
    setPrivatePage(true)
    const robots = document.createElement('meta')
    robots.setAttribute('name', 'robots')
    robots.setAttribute('content', 'noindex, nofollow')
    document.head.appendChild(robots)
    // Never switched back on: see setPrivatePage (one way per page load).
    return () => { robots.remove() }
  }, [])
  useEffect(() => {
    document.title = title
    return () => { document.title = 'Oqupa' }
  }, [title])
}

function rememberSender(reportId: string) {
  try {
    document.cookie = senderCookie(reportId, window.location.protocol === 'https:')
  } catch {
    /* cookies blocked: the server still never counts the sender key */
  }
}

/** Tells the server about this open: at once for the sender's preview, else after a moment on screen. */
function useCountOpen(reportId: string | null, ready: boolean, senderKey: string | null) {
  const sent = useRef(false)
  const keySent = useRef<string | null>(null)
  useEffect(() => {
    if (!reportId || !ready) return
    const deviceId = getOrCreateClientId()
    const send = (extra: { senderKey: string } | { senderDevice: true } | Record<string, never>) => {
      sent.current = true
      recordOwnerReportOpen({ reportId, deviceId, ...extra })
        .then((res) => { if (res?.sender === true) rememberSender(reportId) })
        .catch(() => { /* an open that fails to be told is simply not counted */ })
    }
    if (senderKey) {
      // The sender's preview: told at once (it never counts), once per key.
      if (keySent.current !== senderKey) {
        keySent.current = senderKey
        send({ senderKey })
      }
      return
    }
    if (sent.current) return
    let senderDevice = false
    try { senderDevice = hasSenderCookie(document.cookie, reportId) } catch { senderDevice = false }
    let timer: ReturnType<typeof setTimeout> | null = null
    const stop = () => { if (timer) { clearTimeout(timer); timer = null } }
    const watch = () => {
      if (sent.current) return
      if (document.visibilityState === 'visible') {
        if (!timer) timer = setTimeout(() => { timer = null; send(senderDevice ? { senderDevice: true } : {}) }, OPEN_AFTER_MS)
      } else {
        stop()
      }
    }
    watch()
    document.addEventListener('visibilitychange', watch)
    return () => {
      stop()
      document.removeEventListener('visibilitychange', watch)
    }
  }, [reportId, ready, senderKey])
}

export default function OwnerReportPage() {
  const { reportId: raw } = useParams()
  const reportId = parseReportId(raw)
  const senderKey = useSenderKey()
  const [state, setState] = useState<State>(() => (reportId ? { kind: 'loading' } : { kind: 'unavailable', preparedBy: null }))
  const [attempt, setAttempt] = useState(0)

  const type = state.kind === 'ok' ? propertyTypeOfTitle(state.data.title) : null
  usePrivatePage(state.kind === 'ok' ? `${reportLabel(type)} · Oqupa` : 'Informe · Oqupa')

  useEffect(() => {
    if (!reportId) return
    let live = true
    setState({ kind: 'loading' })
    fetchOwnerReport(reportId)
      .then((data) => {
        if (!live) return
        setState(data?.status === 'ok' ? { kind: 'ok', data } : { kind: 'unavailable', preparedBy: data?.preparedBy ?? null })
      })
      .catch((err: { code?: string }) => {
        if (!live) return
        setState(err?.code === 'functions/invalid-argument' ? { kind: 'unavailable', preparedBy: null } : { kind: 'error' })
      })
    return () => { live = false }
  }, [reportId, attempt])

  useCountOpen(reportId, state.kind === 'ok', senderKey)
  const retry = useCallback(() => setAttempt((n) => n + 1), [])

  return (
    <div className="flex min-h-screen flex-col bg-cream">
      <header className={`${COLUMN} flex items-center justify-between gap-4 pt-5 sm:pt-7`}>
        <Link to="/" aria-label="Oqupa" className="shrink-0">
          <img src={logo} alt="Oqupa" className="h-7 w-auto sm:h-8" />
        </Link>
        {state.kind === 'ok' && updatedLine(state.data.updatedAt) && (
          <p className="text-right text-[13px] text-ink-secondary sm:text-[15px]">{updatedLine(state.data.updatedAt)}</p>
        )}
      </header>
      {state.kind === 'ok' && <Report data={state.data} type={type} />}
      {state.kind === 'loading' && <Loading />}
      {state.kind === 'unavailable' && (
        <main className={`${COLUMN} flex flex-1 items-center justify-center py-16`}>
          <EmptyState
            icon={<FileClock className="h-[26px] w-[26px]" strokeWidth={2} />}
            titleAs="h1"
            title="Este informe ya no está disponible"
            line={askAgainLine(state.preparedBy)}
          />
        </main>
      )}
      {state.kind === 'error' && (
        <main className={`${COLUMN} flex flex-1 items-center justify-center py-16`}>
          <EmptyState
            icon="offline"
            tone="muted"
            titleAs="h1"
            title="No pudimos abrir el informe"
            line="Revisa tu conexión y vuelve a intentarlo."
            action={{ label: 'Reintentar', onClick: retry }}
          />
        </main>
      )}
      {state.kind === 'ok' && <SlimFooter />}
    </div>
  )
}

/** The owner came for the report, not the site: the logo, small, and one line. */
function SlimFooter() {
  return (
    <footer data-testid="report-footer" className="border-t border-border">
      <div className={`${COLUMN} flex flex-wrap items-center gap-x-3 gap-y-1 py-6`}>
        <Link to="/" aria-label="Oqupa" className="shrink-0">
          <img src={logo} alt="Oqupa" className="h-5 w-auto" />
        </Link>
        <p className="text-[13px] text-ink-secondary">Tu próximo hogar ya está en el mapa.</p>
      </div>
    </footer>
  )
}

function Loading() {
  const show = useDelayedFlag(true)
  return (
    <main className={`${COLUMN} flex-1 py-6`} role="status" aria-busy="true" aria-label="Cargando">
      {show && (
        <div aria-hidden="true" data-skeleton="">
          <span className="block h-3.5 w-40 rounded-md bg-surface-strong" />
          <span className="mt-3 block h-8 w-64 max-w-full rounded-md bg-surface-strong" />
          <div className="mt-8 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            {[0, 1, 2, 3].map((i) => <span key={i} className={`${CARD} block h-28`} />)}
          </div>
        </div>
      )}
    </main>
  )
}

function Report({ data, type }: { data: OwnerReportOk; type: string | null }) {
  const prepared = preparedByLine(data.preparedBy)
  const who = data.preparedBy?.firstName || data.preparedBy?.inmName || null
  return (
    <main className={`${COLUMN} flex-1 pb-14`}>
      <p className="mt-6 font-sans text-sm font-medium uppercase tracking-wide text-ink-secondary sm:mt-8">{reportLabel(type)}</p>
      <h1 className="mt-1.5 font-serif text-[30px] font-normal leading-tight text-ink sm:text-[40px]">{data.title}</h1>
      <div className="mt-4 flex items-start gap-3">
        {who && <Avatar name={who} size={44} />}
        <div className="min-w-0 text-[15px] leading-snug">
          {prepared && <p className="text-ink">{prepared}</p>}
          <p className="text-ink-secondary">{watchLine(data.preparedBy)}</p>
        </div>
      </div>
      <p className="mt-6 text-[15px] text-ink-secondary">{periodLine(data.period)}</p>
      {data.numbersReady ? <Sections data={data} type={type} /> : (
        <section className={`${CARD} mt-3 p-6`}>
          <h2 className="font-serif text-[22px] font-normal leading-tight text-ink">Todavía no hay números</h2>
          <p className="mt-2 text-[15px] text-ink-secondary">Los números se actualizan cada noche. Vuelve a abrir este enlace mañana.</p>
        </section>
      )}
    </main>
  )
}

function Sections({ data, type }: { data: OwnerReportOk; type: string | null }) {
  const from = data.from ?? data.daily?.start ?? null
  const to = data.to ?? null
  const marks = markLines(data.daily?.marks)
  // Nothing without data is shown (design review 2026-12-12). Map searches are
  // the exception: spec 04 §4.2 has them read "Necesitamos más datos" until PUB-38.
  const peruWide = useCapabilitySwitch(PERU_WIDE_SWITCH)
  const { names } = usePlaceNames(peruWide)
  const places = placeRows(data.places, peruWide ? names : undefined)
  const hasPlaces = !!places && places.length > 0
  const zone = data.pricePerM2 !== undefined ? zoneLines(data.pricePerM2, type, data.operationType) : null
  const showFacts = data.searches !== undefined || zone !== null
  const hasDaily = !!data.daily && data.daily.seen.length > 0
  return (
    <div className="mt-3 space-y-4">
      {data.numbers && from && to && (
        <TotalsCards
          block={{ from, to, totals: { ...data.numbers, contacts: 0 }, previous: null } as unknown as Block}
          period={String(data.period) as '7' | '30' | '90'}
          propertyType={type}
          countingSince={null}
          whatsappSince={null}
          publishedDay={null}
          isAll={false}
          hideUnrecorded
        />
      )}
      {hasDaily && data.daily && from && to && (
        <OpensByDay
          series={{ start: data.daily.start, seen: data.daily.seen, shown: [], contacts: [] } satisfies Series}
          block={{ from, to }}
          propertyType={type}
          aside={rangeLine(from, to)}
          fill
        >
          {marks.length > 0 && (
            <ul className="mt-2 space-y-1 text-[13px] text-ink-secondary">
              {marks.map((m) => <li key={m}>{m}</li>)}
            </ul>
          )}
        </OpensByDay>
      )}
      {(hasPlaces || showFacts) && (
        <div className={`grid gap-4 ${hasPlaces && showFacts ? 'lg:grid-cols-2' : ''}`}>
          {hasPlaces && data.places?.status === 'ok' && <PlacesCard rows={places} known={data.places.n} type={type} />}
          {showFacts && <FactsCard searches={data.searches !== undefined} zone={zone} />}
        </div>
      )}
    </div>
  )
}

function PlacesCard({ rows, known, type }: { rows: Array<{ label: string; value: number }>; known: number; type: string | null }) {
  // A share of the people whose place is known, never of the biggest row: in the
  // worst case a group of 3 would otherwise fill the card (VAR-07).
  const whole = Math.max(1, known, ...rows.map((r) => r.value))
  return (
    <section className={`${CARD} p-5 sm:p-7`} data-testid="report-places">
      <h2 className="font-serif text-[22px] font-normal leading-tight text-ink">Desde dónde {pronoun(type)} abrieron</h2>
      <p className="mt-1 text-[15px] text-ink-secondary">{knownPlacesLine(known)}</p>
      <ul className="mt-4 space-y-4">
        {rows.map((r) => (
          <li key={r.label}>
            <div className="flex items-baseline justify-between gap-3 text-[15px]">
              <span className="text-ink">{r.label}</span>
              <span className="tabular-nums text-ink">{fmt(r.value)}</span>
            </div>
            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-surface-strong" aria-hidden="true">
              <div data-share="" className="h-full rounded-full bg-secondary" style={{ width: `${Math.min(100, Math.round((r.value / whole) * 1000) / 10)}%` }} />
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

function FactsCard({ searches, zone }: { searches: boolean; zone: { mine: string; zone: string } | null }) {
  return (
    <section className={`${CARD} divide-y divide-border px-5 sm:px-7`}>
      {searches && (
        <div data-testid="report-searches" className="flex gap-3 py-5">
          <Search aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-secondary" strokeWidth={2} />
          <p className="text-[15px] leading-snug text-ink">
            <span className="font-medium">Búsquedas del mapa:</span>{' '}
            <span className="text-ink-secondary">Necesitamos más datos.</span>
          </p>
        </div>
      )}
      {zone && (
        <div data-testid="report-price" className="flex gap-3 py-5">
          <Ruler aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-secondary" strokeWidth={2} />
          <p className="text-[15px] leading-snug text-ink">
            Tu precio por m²: <strong className="font-bold">{zone.mine}</strong>. {zone.zone}
          </p>
        </div>
      )}
    </section>
  )
}
