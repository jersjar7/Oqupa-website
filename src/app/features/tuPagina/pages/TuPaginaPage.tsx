// NEG-22 — «Tu página y QR» (concept F27): the page's link and QR («Tu QR no
// cambia»), Modo vitrina's TV settings with a live preview of the TV, and this
// month's visits from the QR and to the page. «Editar página» opens F28.
// «Imprimir QR» (NEG-23) appears only while its own switch `qrPrint` is on.
// The followers line («personas empezaron a seguirte») waits for ACC-09.
//
// COV-02 (behind `webConceptAlign`): Modo vitrina off as drawn (concept
// w-vitset-off F34) — the TV view a quiet muted box, the settings grey, the
// TV address on one line — and the page not ready yet (w-vitset-notready F35).
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { ChevronRight, Copy, ExternalLink, Eye, MapPin, Pencil, Printer, Store } from 'lucide-react'
import { useConceptAlign } from '@/lib/conceptAlign'
import { usePhonePro } from '@/app/components/shell/phonePro'
import { useDistrictNames } from '@/app/features/inmobiliaria/lib/officialDistricts'
import { PERU_WIDE_SWITCH } from '@/lib/map/peruFence'
import { useSetPageMeta } from '@/app/components/shell/pageMetaContext'
import Button from '@/app/components/ui/Button'
import EmptyState, { PageSkeleton } from '@/app/components/ui/EmptyState'
import Select from '@/app/components/ui/Select'
import Switch from '@/app/components/ui/Switch'
import { FOCUS_RING } from '@/app/components/ui/states'
import { ToastProvider, useToast } from '@/app/components/ui/Toast'
import { copyText } from '@/app/features/share/shareKit'
import { useCapabilitySwitch, useCapabilitySwitchState } from '@/lib/capabilitySwitches'
import QrCode from '@/app/features/companyPages/components/QrCode'
import {
  VITRINA_SECONDS, VITRINA_SHOW, companyPath, displayAddress, pageQrText, shareLink, siteOrigin, vitrinaPath,
  type CompanyFeed, type PublicCompany, type VitrinaSettings,
} from '@/app/features/companyPages/lib/publicPages'
import ImprimirQrDialog, { QR_PRINT_SWITCH } from '@/app/features/qrPrint/ImprimirQrDialog'
import VerifyBanner from '@/app/features/identityCheck/VerifyBanner'
import { useTuPaginaAccess, useTuPaginaData } from '../hooks/useTuPagina'
import { VITRINA_SHOW_LABEL, secondsLabel, shownAddress, visitsWord } from '../lib/tuPagina'
import { updateProfile, type PageStats } from '../services/tuPaginaService'

export const PAGE = 'mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8'
export const CARD = 'min-w-0 rounded-[20px] border border-border bg-white shadow-light'
const OUTLINE_LINK = `inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-white px-3 font-sans text-[13px] whitespace-nowrap sm:px-5 sm:text-sm font-bold uppercase tracking-[1px] text-secondary inset-ring-[1.5px] inset-ring-secondary transition-colors hover:bg-green-soft ${FOCUS_RING}`
const MAIN_LINK = `inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-secondary px-3 font-sans text-[13px] whitespace-nowrap sm:px-5 sm:text-sm font-bold uppercase tracking-[1px] text-white transition-colors hover:bg-green-d ${FOCUS_RING}`

export default function TuPaginaPage() {
  const access = useTuPaginaAccess()
  useSetPageMeta({ title: 'Tu página y QR' })
  if (access.status === 'loading') return <div className={PAGE}><PageSkeleton rows={3} /></div>
  if (access.status === 'off') return <Navigate to="/app" replace />
  return (
    <ToastProvider>
      <TuPaginaLoaded inmId={access.inmId} />
    </ToastProvider>
  )
}

function TuPaginaLoaded({ inmId }: { inmId: string }) {
  const data = useTuPaginaData(inmId)
  const printOn = useCapabilitySwitchState(QR_PRINT_SWITCH) === true
  const drawn = useConceptAlign()
  // VAR-60 (m-w-vitset): the phone's QR card and list of rows, behind `phonePro`.
  const phone = usePhonePro()
  const toast = useToast()
  const location = useLocation()
  const navigate = useNavigate()
  // Back from «Editar página» with the change saved: say so once.
  const saved = (location.state as { saved?: boolean } | null)?.saved === true
  useEffect(() => {
    if (!saved) return
    toast.show({ kind: 'done', message: 'Cambios guardados' })
    navigate(location.pathname, { replace: true, state: null })
  }, [saved, toast, navigate, location.pathname])
  if (data.status === 'loading') return <div className={PAGE}><PageSkeleton rows={3} /></div>
  if (data.status === 'error') {
    return (
      <div className={PAGE}>
        <EmptyState icon="offline" tone="muted" title="No pudimos cargar tu página." action={{ label: 'Reintentar', variant: 'outline', onClick: data.retry }} className="py-16" />
      </div>
    )
  }
  if (data.status === 'not_public') return <TuPaginaNotReady drawn={drawn} />
  const saveVitrina = async (change: Partial<VitrinaSettings>) => {
    const before = data.company
    data.setCompany({ ...before, vitrina: { ...before.vitrina, ...change } })
    const out = await updateProfile(inmId, { vitrina: change })
    if (!out.ok) {
      data.setCompany(before)
      toast.show({ kind: 'error', message: 'No se pudo guardar. Vuelve a intentarlo.' })
      throw new Error(out.code)
    }
  }
  return (
    <TuPaginaView
      company={data.company}
      feed={data.feed}
      stats={data.stats}
      origin={siteOrigin()}
      printOn={printOn}
      onSaveVitrina={saveVitrina}
      onCopied={(ok) => toast.show(ok ? { kind: 'done', message: 'Enlace copiado' } : { kind: 'error', message: 'No se pudo copiar el enlace.' })}
      drawn={drawn}
      phone={phone}
      vitrinaPreview={<VitrinaPreview src={vitrinaPath(data.company)} settings={data.company.vitrina} drawn={drawn} />}
    />
  )
}

const NOT_READY_LINE = 'Aparece en cuanto tu inmobiliaria esté activa en Oqupa.'

/** The page is not public yet: what it says, and when it appears. */
export function TuPaginaNotReady({ drawn }: { drawn: boolean }) {
  if (!drawn) {
    return (
      <div className={PAGE}>
        <EmptyState icon="house" tone="muted" title="Tu página aún no está lista." line={NOT_READY_LINE} className="py-16" />
      </div>
    )
  }
  // COV-02 (w-vitset-notready): the shop of «Tu página y QR» in a soft-green round.
  return (
    <div className={`${PAGE} flex flex-col items-center px-6 pt-16 pb-16 text-center sm:pt-24`}>
      <span data-testid="notready-icon" aria-hidden="true" className="flex size-[84px] items-center justify-center rounded-full bg-green-soft text-secondary">
        <Store className="size-9" strokeWidth={1.9} />
      </span>
      <h2 className="mt-5 font-serif text-[26px] font-normal leading-8 text-ink [text-wrap:balance] sm:text-[28px]">Tu página aún no está lista</h2>
      <p className="mt-2 max-w-[460px] text-[16px] leading-6 text-ink-secondary">{NOT_READY_LINE}</p>
    </div>
  )
}

/** The page itself, from its data — also what the staging /components/tu-pagina page draws. */
export function TuPaginaView({
  company, feed, stats, origin, printOn, onSaveVitrina, onCopied, vitrinaPreview, drawn = false, phone = false,
}: {
  /** VAR-60: the phone's list of rows under the QR card. */
  phone?: boolean
  company: PublicCompany
  feed: CompanyFeed
  stats: PageStats | null
  origin: string
  printOn: boolean
  onSaveVitrina: (change: Partial<VitrinaSettings>) => Promise<void>
  onCopied: (ok: boolean) => void
  vitrinaPreview: ReactNode
  /** COV-02: as drawn (webConceptAlign). */
  drawn?: boolean
}) {
  const [printing, setPrinting] = useState(false)
  const link = shareLink(origin, company, feed)
  const tvUrl = `${origin}${vitrinaPath(company)}`
  const v = company.vitrina
  // COV-02 (w-vitset-off): the settings go grey while Modo vitrina is off.
  const selectLook = drawn ? 'disabled:cursor-not-allowed disabled:bg-surface-muted disabled:text-ink-tertiary' : undefined

  return (
    <div className={`${PAGE} flex flex-col gap-4 sm:gap-5`} data-testid="tu-pagina">
      <VerifyBanner inmId={company.id} />
      {!phone && (
        <div className="grid grid-cols-2 gap-2.5 sm:flex sm:items-center sm:justify-end">
          <Link to={companyPath(company)} className={OUTLINE_LINK}><Eye aria-hidden="true" className="h-[18px] w-[18px]" /> Ver mi página</Link>
          <Link to="/app/pagina/editar" className={MAIN_LINK}><Pencil aria-hidden="true" className="h-[18px] w-[18px]" /> Editar página</Link>
        </div>
      )}

      <div className="grid gap-4 sm:gap-5 lg:grid-cols-[minmax(280px,1fr)_2fr]">
        {/* El QR y el enlace */}
        <section className={`${CARD} flex flex-col items-center gap-4 p-6 text-center`} aria-label="Tu QR y tu enlace" data-testid="tu-pagina-qr">
          <QrCode text={pageQrText(origin, company, feed)} label={`Código QR de la página de ${company.name}`} className="h-[180px] w-[180px] rounded-[14px] p-3 inset-ring-1 inset-ring-border" />
          <div>
            <p className="break-all font-sans text-base font-medium text-ink">{displayAddress(origin, company)}</p>
            <p className="mt-0.5 font-sans text-sm text-ink-secondary">Tu QR no cambia.</p>
          </div>
          <div className={`flex w-full flex-col gap-2.5 ${phone ? '' : 'max-w-[300px]'}`}>
            {printOn && feed.shortCode && (
              <Button variant="main" onClick={() => setPrinting(true)}>
                <Printer aria-hidden="true" className="h-[18px] w-[18px]" /> Imprimir QR
              </Button>
            )}
            <Button variant="outline" onClick={() => { void copyText(link).then(onCopied) }}>
              <Copy aria-hidden="true" className="h-[18px] w-[18px]" /> Copiar enlace
            </Button>
          </div>
        </section>

        {phone && <PhoneRows company={company} />}

        {/* Modo vitrina */}
        <section className={`${CARD} flex flex-col gap-4 p-5 sm:p-6`} aria-label="Modo vitrina" data-testid="tu-pagina-vitrina">
          {feed.extras ? (
            <>
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <h2 className="font-serif text-[22px] font-normal leading-tight text-ink">Modo vitrina</h2>
                  <p className="mt-1 font-sans text-[15px] text-ink-secondary">Tu mapa y tus propiedades en la pantalla de la oficina. Ábrelo en el navegador del televisor.</p>
                </div>
                <div className="flex-none pt-1">
                  <Switch label="Modo vitrina" hideLabel checked={v.on} onChange={(on) => onSaveVitrina({ on })} />
                </div>
              </div>
              {vitrinaPreview}
              <div className="grid gap-3 sm:grid-cols-[2fr_1fr]">
                <Select
                  label="Mostrar"
                  id="vitrina-mostrar"
                  className={selectLook}
                  value={v.show}
                  disabled={!v.on}
                  options={VITRINA_SHOW.map((s) => ({ value: s, label: drawn && s === 'todas' ? 'Todas las propiedades disponibles' : VITRINA_SHOW_LABEL[s] }))}
                  onChange={(e) => { void onSaveVitrina({ show: e.target.value as VitrinaSettings['show'] }).catch(() => {}) }}
                />
                <Select
                  label="Cambiar cada"
                  id="vitrina-cada"
                  className={selectLook}
                  value={String(v.seconds)}
                  disabled={!v.on}
                  options={VITRINA_SECONDS.map((s) => ({ value: String(s), label: secondsLabel(s) }))}
                  onChange={(e) => { void onSaveVitrina({ seconds: Number(e.target.value) }).catch(() => {}) }}
                />
              </div>
              <p data-testid="vitrina-address" className="font-sans text-sm text-ink-secondary">
                Dirección para el televisor:{drawn ? ' ' : <br />}<span className="break-all font-medium text-ink">{shownAddress(tvUrl)}</span>
              </p>
            </>
          ) : (
            <div>
              <h2 className="font-serif text-[22px] font-normal leading-tight text-ink">Modo vitrina</h2>
              <p className="mt-1 font-sans text-[15px] text-ink-secondary">Tu mapa y tus propiedades en la pantalla de la oficina. Viene con Oqupa Negocio.</p>
            </div>
          )}
        </section>
      </div>

      {/* Este mes. «personas empezaron a seguirte» llega con ACC-09. */}
      <div className="grid gap-4 sm:grid-cols-2 sm:gap-5" data-testid="tu-pagina-numeros">
        <MonthNumber value={stats?.qrVisits ?? null} line={`${visitsWord(stats?.qrVisits ?? 0)} a tu página desde el QR este mes`} testId="visitas-qr" />
        <MonthNumber value={stats?.pageVisits ?? null} line={`${visitsWord(stats?.pageVisits ?? 0)} a tu página este mes`} testId="visitas-pagina" />
      </div>

      {printing && feed.shortCode && (
        <ImprimirQrDialog open onClose={() => setPrinting(false)} company={company} shortCode={feed.shortCode} />
      )}
    </div>
  )
}

function MonthNumber({ value, line, testId }: { value: number | null; line: string; testId: string }) {
  return (
    <div className={`${CARD} p-5`} data-testid={testId}>
      <p className="font-serif text-[32px] font-normal leading-none text-ink">{value === null ? '—' : value.toLocaleString('es-PE')}</p>
      <p className="mt-2 font-sans text-sm text-ink-secondary">{value === null ? 'No pudimos leer las visitas de este mes.' : line}</p>
    </div>
  )
}

/**
 * The TV as it is now: the real Modo vitrina page, drawn at 1280 × 720 and
 * scaled into the card. Not clickable. Reloaded when a setting changes.
 */
export function VitrinaPreview({ src, settings, drawn = false }: { src: string; settings: VitrinaSettings; drawn?: boolean }) {
  const box = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(0.4)
  useEffect(() => {
    const el = box.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(([e]) => { if (e) setScale(e.contentRect.width / 1280) })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  // COV-02 (w-vitset-off): off, a quiet muted box — no TV frame around nothing.
  const frame = drawn && !settings.on
    ? 'relative h-[180px] w-full overflow-hidden rounded-[14px] border border-border bg-surface-muted sm:h-[190px]'
    : 'relative aspect-video w-full overflow-hidden rounded-[14px] bg-ink ring-4 ring-ink'
  return (
    <div ref={box} className={frame} data-testid="vitrina-preview">
      {settings.on ? (
        <iframe
          key={`${settings.show}-${settings.seconds}`}
          src={src}
          title="Vista previa del modo vitrina"
          tabIndex={-1}
          aria-hidden="true"
          className="pointer-events-none absolute left-0 top-0 origin-top-left border-0"
          style={{ width: 1280, height: 720, transform: `scale(${scale})` }}
        />
      ) : (
        <div className="flex h-full items-center justify-center bg-surface-muted px-4">
          <p className={`font-sans text-ink-secondary ${drawn ? 'text-[15.5px]' : 'text-sm'}`}>Modo vitrina está apagado.</p>
        </div>
      )}
    </div>
  )
}

/** m-w-vitset: the rows under the QR card, each a way into the page. */
function PhoneRows({ company }: { company: PublicCompany }) {
  const peruWide = useCapabilitySwitch(PERU_WIDE_SWITCH)
  const { names } = useDistrictNames(company.districts, peruWide)
  const row = 'flex min-h-[64px] items-center gap-3.5 py-2.5'
  const icon = 'flex size-12 shrink-0 items-center justify-center rounded-[14px] bg-green-soft text-secondary'
  const item = (to: string, glyph: ReactNode, title: string, line?: string) => (
    <li className="border-b border-separator last:border-b-0">
      <Link to={to} className={`${row} ${FOCUS_RING}`}>
        <span aria-hidden="true" className={icon}>{glyph}</span>
        <span className="min-w-0 flex-1">
          <span className="block font-sans text-[18px] font-medium leading-tight text-ink">{title}</span>
          {line && <span className="block truncate text-[16px] text-ink-secondary">{line}</span>}
        </span>
        <ChevronRight aria-hidden="true" className="h-5 w-5 shrink-0 text-ink-secondary" />
      </Link>
    </li>
  )
  return (
    <ul aria-label="Tu página" className={`${CARD} px-4`}>
      {item(companyPath(company), <ExternalLink className="h-[22px] w-[22px]" />, 'Ver mi página')}
      {item('/app/pagina/editar', <Pencil className="h-[22px] w-[22px]" />, 'Editar página', 'Logo, portada, descripción')}
      {item('/app/pagina/editar', <MapPin className="h-[22px] w-[22px]" />, 'Distritos donde trabajan', names.join(', ') || undefined)}
    </ul>
  )
}
