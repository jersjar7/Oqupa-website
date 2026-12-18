// NEG-05, the sender's half — "Informe para el dueño" (concept board G16
// w-an-ownerreport; the statuses the web board leaves out come from the app's
// report-list: "Apagado el …", "Venció el … · Enviar de nuevo").
//
// Left: a new report for one listing — who it is for, what it includes, the
// period — sent from the person's own WhatsApp (wa.me with the message
// written; the person picks the chat) or copied as a link. Oqupa cannot know
// it was sent, so the right-hand list, "Tus informes", says when each was
// created and whether it was opened, with a switch per report.
//
// Behind the `ownerReports` server switch (config/capabilities; missing =
// off, so production never shows it). The list is behind the
// `ownerReportsRead` RULES flag: with it off the read is refused and the list
// says it is not available yet. Personal accounts only (accountKey == uid):
// company reports come with the membership-based reads.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Navigate, useSearchParams } from 'react-router-dom'
import { Copy, Ellipsis, ExternalLink, FileDown, Home, ShieldCheck, User } from 'lucide-react'
import { useAuthStore } from '@/stores/authStore'
import { useCapabilitySwitchState } from '@/lib/capabilitySwitches'
import { useSetPageMeta } from '@/app/components/shell/pageMetaContext'
import { useUserListingsWithProperties } from '@/hooks/useListings'
import Button from '@/app/components/ui/Button'
import BackLink from '@/app/components/ui/BackLink'
import Switch from '@/app/components/ui/Switch'
import SegmentedControl from '@/app/components/ui/SegmentedControl'
import Menu from '@/app/components/ui/Menu'
import EmptyState, { PageSkeleton } from '@/app/components/ui/EmptyState'
import { ToastProvider, useToast } from '@/app/components/ui/Toast'
import { FIELD_FOCUS, FOCUS_RING } from '@/app/components/ui/states'
import Section from '@/app/features/analytics/components/Section'
import { WhatsAppGlyph } from '@/app/features/share/WhatsAppGlyph'
import { copyText, openTab, whatsAppShareUrl } from '@/app/features/share/shareKit'
import { thumbnail } from '@/lib/imageUrl'
import type { ListingWithProperty } from '@/types/explore'
import {
  DEFAULT_INCLUDE, DEFAULT_PERIOD, OWNER_NAME_MAX, cleanOwnerName, OWNER_REPORTS_SWITCH, SECTION_ROWS,
  createdText, listingLabel, listingTitle, ownerReportLink, previewHref, reportState, statusLines,
  whatsAppReportMessage,
  type Include, type Period, type SentReport,
} from './sender'
import { createOwnerReport, newIdempotencyKey, setOwnerReportEnabled } from './senderService'
import { useMyOwnerReports } from './useMyOwnerReports'
import ReportPdfDialog from './ReportPdfDialog'

/** The statuses the owner screen has numbers for (functions/lib/owner-analytics.js OWNER_STATUSES). */
const REPORTABLE = new Set<string>(['active', 'deactivated', 'expired', 'sold', 'rented'])
const NOT_YET = new Set(['permission-denied', 'failed-precondition'])
const NOTHING_INCLUDED = 'Elige al menos una parte para el informe.'
const NAME_TOO_LONG = `Escribe el nombre del dueño (hasta ${OWNER_NAME_MAX} letras).`
const PERIODS: Array<{ value: `${Period}`; label: string }> = [
  { value: '7', label: '7 días' },
  { value: '30', label: '30 días' },
  { value: '90', label: '90 días' },
]

export default function OwnerReportsPage() {
  const on = useCapabilitySwitchState(OWNER_REPORTS_SWITCH)
  useSetPageMeta({ title: 'Informe para el dueño' })

  if (on === 'loading') {
    return (
      <div className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <PageSkeleton rows={3} />
      </div>
    )
  }
  if (!on) return <Navigate to="/app/analitica" replace />
  return (
    <ToastProvider>
      <ReportsBody />
    </ToastProvider>
  )
}

interface Pick {
  id: string
  title: string
  label: string
  propertyType: string | null
  distrito: string | null
  photo: string | null
}

function pickOf({ listing, property }: ListingWithProperty): Pick {
  const distrito = property?.location?.distrito?.trim() || null
  const photo = (listing.media?.photoKeys ?? [])[0] ?? (listing.media?.propertyPhotoUrls ?? [])[0] ?? null
  return {
    id: listing.id,
    title: listingTitle(property?.propertyType, distrito),
    label: listingLabel({
      propertyType: property?.propertyType,
      distrito,
      price: listing.price,
      operationType: property?.operationType ?? 'venta',
      rentalDurationType: property?.rentalDurationType,
    }),
    propertyType: property?.propertyType ?? null,
    distrito,
    photo,
  }
}

function ReportsBody() {
  const uid = useAuthStore((s) => s.firebaseUser?.uid ?? null)
  const [params] = useSearchParams()
  const listingsQuery = useUserListingsWithProperties(uid ?? undefined)
  const reports = useMyOwnerReports(uid, true)
  const { show } = useToast()
  // REP-01: the report whose «Informe en PDF» window is open.
  const [pdfFor, setPdfFor] = useState<SentReport | null>(null)

  const picks = useMemo(
    () => ((listingsQuery.data ?? []) as ListingWithProperty[])
      // A company listing's report belongs to the inmobiliaria (accountKey inm_<id>), which this
      // personal list cannot read yet (spec 04 §4.1): it is made from the company's own place later.
      .filter((x) => REPORTABLE.has(x.listing.status) && !(x.listing as { inmId?: unknown }).inmId).map(pickOf),
    [listingsQuery.data],
  )
  const byId = useMemo(() => new Map(picks.map((p) => [p.id, p])), [picks])

  // The form. "Enviar de nuevo" fills it from an expired report.
  const wanted = params.get('propiedad')
  const [listingId, setListingId] = useState<string>('')
  const [ownerName, setOwnerName] = useState('')
  const [include, setInclude] = useState<Include>({ ...DEFAULT_INCLUDE })
  const [period, setPeriod] = useState<`${Period}`>(`${DEFAULT_PERIOD}`)
  const formRef = useRef<HTMLDivElement>(null)
  // True while a report is being made: nothing may change the form under it.
  const creatingRef = useRef(false)
  const [pickedByHand, setPickedByHand] = useState(false)
  const nameRef = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (listingId && byId.has(listingId)) return
    const first = (wanted && byId.has(wanted) ? wanted : picks[0]?.id) ?? ''
    if (first !== listingId) setListingId(first)
  }, [wanted, byId, picks, listingId])

  const sendAgain = (r: SentReport) => {
    if (creatingRef.current) return
    // Never the old owner's name on another property.
    if (!byId.has(r.listingId)) {
      show({ kind: 'error', message: 'Esa propiedad ya no puede tener informe.' })
      return
    }
    setPickedByHand(true)
    setListingId(r.listingId)
    setOwnerName(r.ownerName ?? '')
    setInclude({ ...r.include })
    setPeriod(`${r.period}`)
    formRef.current?.scrollIntoView?.({ block: 'start', behavior: 'smooth' })
    nameRef.current?.focus()
  }

  const code = (reports.error as { code?: string } | null)?.code
  useEffect(() => {
    // The missing index looks to the person exactly like the rules flag being off; say which in the console.
    if (code === 'failed-precondition') console.warn('Informes: the ownerReports composite index is missing on this project (accountKey, createdAt desc).', reports.error)
  }, [code, reports.error])

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <BackLink to="/app/analitica">Analítica</BackLink>
      <div className="mt-4 grid grid-cols-[minmax(0,1fr)] items-start gap-5 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
        <div ref={formRef} className="scroll-mt-24">
          {listingsQuery.isLoading ? (
            <Section title="Nuevo informe para un dueño"><PageSkeleton rows={3} /></Section>
          ) : picks.length === 0 ? (
            <Section title="Nuevo informe para un dueño">
              <p className="py-4 text-base text-ink-secondary">Cuando publiques una propiedad, podrás enviar su informe.</p>
            </Section>
          ) : (
            <NewReport
              uid={uid}
              picks={picks}
              byId={byId}
              listingId={listingId}
              setListingId={(v) => { setPickedByHand(true); setListingId(v) }}
              ownerName={ownerName}
              setOwnerName={setOwnerName}
              include={include}
              setInclude={setInclude}
              period={period}
              setPeriod={setPeriod}
              nameRef={nameRef}
              busyRef={creatingRef}
              unknownWanted={!!wanted && !byId.has(wanted) && !pickedByHand}
              onCreated={() => { setPickedByHand(true); void reports.refetch() }}
              say={show}
            />
          )}
        </div>
        <div className="flex flex-col gap-4">
          <Section title="Tus informes">
            {reports.isLoading ? (
              <PageSkeleton rows={3} />
            ) : reports.error ? (
              NOT_YET.has(code ?? '') ? (
                <EmptyState className="py-6" icon="lock" tone="muted" title="Tus informes todavía no están disponibles" />
              ) : (
                <EmptyState
                  className="py-6"
                  icon="offline"
                  tone="muted"
                  title="No pudimos cargar tus informes"
                  line="Revisa tu internet y vuelve a intentarlo."
                  action={{ label: 'Reintentar', variant: 'outline', onClick: () => void reports.refetch() }}
                />
              )
            ) : (reports.data ?? []).length === 0 ? (
              <p className="py-2 text-base text-ink-secondary">Aquí verás cada informe que envíes y cuándo se abre.</p>
            ) : (
              <ul aria-label="Tus informes" className="-mb-2 flex flex-col divide-y divide-border">
                {(reports.data ?? []).map((r) => (
                  <ReportRow
                    key={r.id}
                    report={r}
                    pick={byId.get(r.listingId) ?? null}
                    uid={uid}
                    onChanged={() => reports.refetch()}
                    onSendAgain={() => sendAgain(r)}
                    onPdf={() => setPdfFor(r)}
                    say={show}
                  />
                ))}
              </ul>
            )}
          </Section>
          <p className="flex items-center gap-2.5 rounded-2xl bg-surface-muted px-5 py-4 text-base text-ink-secondary">
            <ShieldCheck aria-hidden="true" className="h-5 w-5 shrink-0 text-secondary" strokeWidth={1.8} />
            Verás cuándo lo abre.
          </p>
        </div>
      </div>
      {pdfFor && (
        <ReportPdfDialog
          key={pdfFor.id}
          open
          onClose={() => setPdfFor(null)}
          reportId={pdfFor.id}
          title={byId.get(pdfFor.listingId)?.title ?? 'Tu propiedad'}
          ownerName={pdfFor.ownerName}
          propertyType={byId.get(pdfFor.listingId)?.propertyType ?? null}
          initialPeriod={pdfFor.period}
          say={show}
        />
      )}
    </div>
  )
}

type Say = ReturnType<typeof useToast>['show']

interface Made { link: string; reportId: string; senderKey: string | null; message: string }

function NewReport({
  uid, picks, byId, listingId, setListingId, ownerName, setOwnerName, include, setInclude, period, setPeriod,
  nameRef, busyRef, unknownWanted, onCreated, say,
}: {
  uid: string | null
  picks: Pick[]
  byId: Map<string, Pick>
  listingId: string
  setListingId: (v: string) => void
  ownerName: string
  setOwnerName: (v: string) => void
  include: Include
  setInclude: (v: Include) => void
  period: `${Period}`
  setPeriod: (v: `${Period}`) => void
  nameRef: React.RefObject<HTMLInputElement | null>
  busyRef: React.MutableRefObject<boolean>
  /** The address asked for a listing that cannot have a report: the form says so. */
  unknownWanted: boolean
  onCreated: () => void
  say: Say
}) {
  const [busy, setBusy] = useState<'whatsapp' | 'copy' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [made, setMade] = useState<Made | null>(null)
  // One key per form content: a retry after a lost answer replays the same
  // report instead of making a second; any change to the form takes a new one.
  const keyRef = useRef<string | null>(null)
  const name = cleanOwnerName(ownerName)
  const formKey = JSON.stringify([listingId, name, include, period])
  const lastFormKey = useRef(formKey)
  if (lastFormKey.current !== formKey) {
    lastFormKey.current = formKey
    keyRef.current = null
  }
  // Editing the form after a report was made starts a new one.
  useEffect(() => { setMade(null); setError(null) }, [formKey])

  const nameError = name.length > OWNER_NAME_MAX ? NAME_TOO_LONG : null

  const share = useCallback(async (how: 'whatsapp' | 'copy', m: Made) => {
    if (how === 'whatsapp') {
      if (!openTab(whatsAppShareUrl(m.message))) say({ kind: 'error', message: 'Tu navegador bloqueó la ventana de WhatsApp. Vuelve a tocar Enviar por WhatsApp.' })
      return
    }
    const ok = await copyText(m.link)
    say(ok ? { kind: 'done', message: 'Enlace copiado' } : { kind: 'error', message: 'No se pudo copiar el enlace.' })
  }, [say])

  const create = async (how: 'whatsapp' | 'copy') => {
    if (busyRef.current || !uid) return
    if (!Object.values(include).some(Boolean)) { setError(NOTHING_INCLUDED); return }
    if (nameError) { setError(nameError); nameRef.current?.focus(); return }
    const pick = byId.get(listingId)
    if (!pick) return
    busyRef.current = true
    setBusy(how)
    setError(null)
    keyRef.current ??= newIdempotencyKey()
    // A browser lets a page open a window or write the clipboard only inside
    // the tap; the report is made after a round trip. So both start now: the
    // WhatsApp window opens empty and is sent on once the link exists; the
    // clipboard is handed a promise of the link (Safari, Chrome).
    const early = how === 'whatsapp' ? openBlank() : null
    let resolveLink: (link: string | null) => void = () => {}
    const linkSoon = new Promise<string | null>((res) => { resolveLink = res })
    const clipboard = how === 'copy' ? copyWhenReady(linkSoon) : null
    let sent = false
    try {
      const r = await createOwnerReport({
        uid,
        listingId,
        ownerName: name || null,
        include,
        period: Number(period) as Period,
        idempotencyKey: keyRef.current,
      })
      if (!r.ok) { setError(r.message); return }
      keyRef.current = null
      const link = ownerReportLink(window.location.origin, r.path)
      const m: Made = {
        link,
        reportId: r.reportId,
        senderKey: r.senderKey,
        message: whatsAppReportMessage({ ownerName: name || null, propertyType: pick.propertyType, distrito: pick.distrito, link }),
      }
      setMade(m)
      onCreated()
      resolveLink(link)
      if (early) {
        early.location.href = whatsAppShareUrl(m.message)
        sent = true
        return
      }
      if (clipboard && (await clipboard)) {
        say({ kind: 'done', message: 'Enlace copiado' })
        return
      }
      await share(how, m)
    } finally {
      resolveLink(null)
      // A refused or failed report: the empty window goes away.
      if (early && !sent) early.close()
      busyRef.current = false
      setBusy(null)
    }
  }

  const fieldBox = `flex h-[52px] items-center gap-2.5 rounded-chip bg-white px-3.5 inset-ring-1 inset-ring-separator hover:inset-ring-ink-tertiary ${FIELD_FOCUS}`
  return (
    <Section title="Nuevo informe para un dueño">
      {/* Nothing changes while the report is being made: the link must be for what is on screen. */}
      <fieldset disabled={busy !== null} className="min-w-0 border-0 p-0">
      <div className="flex flex-col gap-3">
        <label htmlFor="report-listing" className="sr-only">Propiedad</label>
        <div className={fieldBox}>
          <Home aria-hidden="true" className="h-5 w-5 shrink-0 text-secondary" strokeWidth={1.8} />
          <select
            id="report-listing"
            value={listingId}
            onChange={(e) => setListingId(e.target.value)}
            className="h-full min-w-0 flex-1 cursor-pointer truncate bg-transparent font-sans text-base text-ink outline-none"
          >
            {picks.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
          </select>
        </div>
        {unknownWanted && (
          <p role="status" className="font-sans text-[15px] text-ink-secondary">La propiedad que abriste no puede tener informe. Elige otra.</p>
        )}
        <label htmlFor="report-owner" className="sr-only">Nombre del dueño</label>
        <div className={`${fieldBox} ${nameError ? '!inset-ring-2 !inset-ring-error' : ''}`}>
          <User aria-hidden="true" className="h-5 w-5 shrink-0 text-secondary" strokeWidth={1.8} />
          <input
            ref={nameRef}
            id="report-owner"
            value={ownerName}
            onChange={(e) => setOwnerName(e.target.value)}
            placeholder="Nombre del dueño"
            autoComplete="off"
            aria-invalid={nameError ? 'true' : undefined}
            className="h-full min-w-0 flex-1 truncate bg-transparent font-sans text-base text-ink outline-none placeholder:text-ink-tertiary"
          />
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <p id="report-period" className="font-sans text-sm font-medium uppercase tracking-[0.6px] text-ink-secondary">Periodo</p>
        <SegmentedControl label="Periodo" options={PERIODS} value={period} onChange={setPeriod} className="w-full sm:w-[300px]" />
      </div>

      <p className="mt-5 font-sans text-sm font-medium uppercase tracking-[0.6px] text-ink-secondary">Qué incluye</p>
      <ul className="mt-1 flex flex-col">
        {SECTION_ROWS.map((row) => (
          <li key={row.key} className="flex min-h-14 items-center justify-between gap-4">
            <span aria-hidden="true" className="min-w-0 font-sans text-base text-ink">{row.label}</span>
            <Switch
              hideLabel
              label={row.label}
              checked={include[row.key]}
              onChange={(next) => setInclude({ ...include, [row.key]: next })}
            />
          </li>
        ))}
      </ul>

      </fieldset>

      {error && (
        <p role="alert" className="mt-3 rounded-[12px] bg-red-soft px-4 py-3 font-sans text-[15px] leading-5 text-error-strong">{error}</p>
      )}

      {made ? (
        <ReadyPanel made={made} onShare={(how) => void share(how, made)} onPreview={() => preview(made.reportId, made.senderKey, say)} />
      ) : (
        <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
          <Button variant="main" isLoading={busy === 'whatsapp'} onClick={() => void create('whatsapp')} aria-label="Enviar por WhatsApp" className="w-full sm:w-auto">
            <WhatsAppGlyph size={20} />Enviar por WhatsApp
          </Button>
          <Button variant="outline" isLoading={busy === 'copy'} onClick={() => void create('copy')} aria-label="Copiar enlace" className="w-full sm:w-auto">
            Copiar enlace
          </Button>
        </div>
      )}
    </Section>
  )
}

/** After the report is made: its link, ready to send again or copy, and the sender's own look at it. */
function ReadyPanel({ made, onShare, onPreview }: { made: Made; onShare: (how: 'whatsapp' | 'copy') => void; onPreview: () => void }) {
  return (
    <div className="mt-5 flex flex-col gap-3 rounded-[14px] bg-green-soft p-4" data-testid="report-ready">
      <p className="font-sans text-base font-medium text-ink">Informe listo</p>
      <p className="break-all font-sans text-[15px] text-ink-secondary">{made.link}</p>
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
        <Button variant="main" onClick={() => onShare('whatsapp')} aria-label="Enviar por WhatsApp" className="w-full sm:w-auto">
          <WhatsAppGlyph size={20} />Enviar por WhatsApp
        </Button>
        <Button variant="outline" onClick={() => onShare('copy')} aria-label="Copiar enlace" className="w-full sm:w-auto">
          Copiar enlace
        </Button>
      </div>
      {/* A button, not a link: a link's address (with the key after #) could be copied to the owner. */}
      <button
        type="button"
        onClick={onPreview}
        className={`inline-flex min-h-11 cursor-pointer items-center gap-1.5 self-start rounded font-sans text-base font-medium text-secondary underline-offset-[3px] hover:underline ${FOCUS_RING}`}
      >
        Ver informe
        <ExternalLink aria-hidden="true" className="h-4 w-4" />
      </button>
    </div>
  )
}

/** The sender's own look at a report; the key after '#' keeps the visit out of the count. */
function preview(reportId: string, senderKey: string | null, say: Say) {
  if (!openTab(ownerReportLink(window.location.origin, previewHref(reportId, senderKey)))) {
    say({ kind: 'error', message: 'Tu navegador bloqueó la ventana. Vuelve a intentarlo.' })
  }
}

/** An empty window opened inside the tap, sent on once its address exists. */
function openBlank(): Window | null {
  try {
    const w = window.open('about:blank', '_blank')
    if (!w) return null
    try { w.opener = null } catch { /* already cut off */ }
    return w
  } catch {
    return null
  }
}

/** Starts a clipboard write inside the tap with the text to come; false when the browser cannot. */
async function copyWhenReady(text: Promise<string | null>): Promise<boolean> {
  try {
    if (typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) return false
    const blob = text.then((t) => {
      if (t === null) throw new Error('no link')
      return new Blob([t], { type: 'text/plain' })
    })
    await navigator.clipboard.write([new ClipboardItem({ 'text/plain': blob })])
    return true
  } catch {
    return false
  }
}

function ReportRow({ report, pick, uid, onChanged, onSendAgain, onPdf, say }: {
  report: SentReport
  pick: Pick | null
  uid: string | null
  onChanged: () => Promise<unknown>
  onSendAgain: () => void
  /** REP-01: opens «Informe en PDF» for this report. */
  onPdf: () => void
  say: Say
}) {
  const now = new Date()
  const state = reportState(report, now)
  const status = statusLines(report, now)
  const title = pick?.title ?? 'Propiedad que ya no está'
  const switchLabel = `Informe de ${title}${report.ownerName ? ` para ${report.ownerName}` : ''}`
  const live = state === 'opened' || state === 'unopened'
  const link = ownerReportLink(window.location.origin, `/informe/${encodeURIComponent(report.id)}`)

  const toggle = async (enabled: boolean) => {
    if (!uid) throw new Error('signed out')
    const r = await setOwnerReportEnabled({
      uid, reportId: report.id, enabled, expectedVersion: report.version, idempotencyKey: newIdempotencyKey(),
    })
    if (!r.ok) {
      // Read the list again: a stale version gets the new one, and a report
      // already in the wanted state (switched elsewhere) needs no complaint.
      const fresh = (await onChanged().catch(() => null)) as { data?: SentReport[] } | null
      if (fresh?.data?.find((x) => x.id === report.id)?.enabled === enabled) return
      say({ kind: 'error', message: r.message })
      throw new Error(r.code)
    }
    await onChanged()
    say({ kind: 'done', message: enabled ? 'Informe encendido' : 'Informe apagado' })
  }

  const entries = [
    // REP-01: the designed A4 document — only while the property is still one of the person's.
    ...(pick ? [{
      id: 'pdf',
      label: 'Informe en PDF',
      icon: <FileDown className="h-[19px] w-[19px]" />,
      onSelect: onPdf,
    }] : []),
    ...(report.senderKey ? [{
      id: 'preview',
      label: 'Ver informe',
      icon: <ExternalLink className="h-[19px] w-[19px]" />,
      onSelect: () => preview(report.id, report.senderKey, say),
    }] : []),
    ...(live ? [
      {
        id: 'copy',
        label: 'Copiar enlace',
        icon: <Copy className="h-[19px] w-[19px]" />,
        onSelect: () => {
          void copyText(link).then((ok) => say(ok ? { kind: 'done', message: 'Enlace copiado' } : { kind: 'error', message: 'No se pudo copiar el enlace.' }))
        },
      },
      {
        id: 'whatsapp',
        label: 'Enviar por WhatsApp',
        icon: <WhatsAppGlyph size={19} />,
        onSelect: () => {
          const message = whatsAppReportMessage({ ownerName: report.ownerName, propertyType: pick?.propertyType, distrito: pick?.distrito, link })
          if (!openTab(whatsAppShareUrl(message))) say({ kind: 'error', message: 'Tu navegador bloqueó la ventana de WhatsApp. Vuelve a intentarlo.' })
        },
      },
    ] : []),
  ]

  return (
    <li className="flex items-start gap-2.5 py-4 sm:gap-4">
      <span
        aria-hidden="true"
        className="mt-0.5 h-11 w-11 shrink-0 rounded-[10px] sm:h-12 sm:w-16 bg-surface-muted bg-cover bg-center"
        style={pick?.photo ? { backgroundImage: `url(${thumbnail(pick.photo)})` } : undefined}
      />
      {/* One column of words, as the app's Informes enviados: it fits beside the form and on a phone. */}
      <div className="min-w-0 flex-1">
        <p className="truncate font-sans text-base font-medium text-ink">{title}</p>
        <p className="text-[15px] text-ink-secondary">
          {report.ownerName && <><span className="break-words">Para {report.ownerName}</span>{' · '}</>}
          {createdText(report, now)}
        </p>
        <StatusWords status={status}>
          {state === 'expired' && (
            <>
              {' · '}
              <button
                type="button"
                onClick={onSendAgain}
                className={`cursor-pointer rounded font-medium text-secondary underline-offset-[3px] hover:underline ${FOCUS_RING}`}
              >
                Enviar de nuevo
              </button>
            </>
          )}
        </StatusWords>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        {state !== 'expired' && (
          <Switch hideLabel label={switchLabel} checked={report.enabled} onChange={toggle} />
        )}
        <Menu
          label={`Acciones del ${switchLabel.charAt(0).toLowerCase()}${switchLabel.slice(1)}`}
          align="right"
          entries={entries}
          renderTrigger={({ ref, open: _open, ...t }) => (
            <button
              ref={ref}
              type="button"
              aria-label="Más acciones"
              {...t}
              className={`flex h-10 w-10 cursor-pointer items-center justify-center rounded-full text-ink hover:bg-surface-muted ${FOCUS_RING}`}
            >
              <Ellipsis aria-hidden="true" className="h-5 w-5" />
            </button>
          )}
        />
      </div>
    </li>
  )
}

function StatusWords({ status, children }: { status: ReturnType<typeof statusLines>; children?: ReactNode }) {
  return (
    <p className={`text-[15px] font-medium ${status.tone === 'green' ? 'text-secondary' : 'text-ink-secondary'}`}>
      {status.main}
      {status.sub && ` · ${status.sub}`}
      {children}
    </p>
  )
}
