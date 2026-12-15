// Staging-only (like /components, never in a production build): NEG-22's
// «Tu página y QR» and «Editar página» and NEG-23's printed QR drawn from
// fixed example data, so the design review and the verification screenshots
// do not need a signed-in admin or the server. /components/tu-pagina?ver=
//   pagina | pagina-sin-negocio | editar | imprimir | cartel | tarjetas
import { useSearchParams } from 'react-router-dom'
import { ToastProvider } from '@/app/components/ui/Toast'
import { TuPaginaView } from '@/app/features/tuPagina/pages/TuPaginaPage'
import { EditarForm } from '@/app/features/tuPagina/pages/EditarPaginaPage'
import ImprimirQrDialog, { PRINT_ORIGIN, printedQrText, sheetCompanyOf, useQrSvg } from '@/app/features/qrPrint/ImprimirQrDialog'
import { CardSheetA4, PosterA4 } from '@/app/features/qrPrint/QrSheets'
import type { CompanyFeed, PublicCompany } from '@/app/features/companyPages/lib/publicPages'

const COMPANY: PublicCompany = {
  id: 'inmDemo0001', name: 'Sol del Norte', slug: 'sol-del-norte',
  about: 'Desde 2014 ayudamos a familias de Piura a comprar y alquilar casas en Piura y Castilla.',
  logoKey: null, coverKey: null, districts: ['PE200101', 'PE200104'], whatsapp: '51900000104', rucVerified: true, sinceYear: 2024,
  vitrina: { on: true, show: 'todas', seconds: 12 },
}
const FEED: CompanyFeed = { public: true, slug: 'sol-del-norte', shortCode: 'abc2def', listingIds: ['l1'], listingCount: 42, vitrinaIds: ['l1'], extras: true }
const PHOTOS = ['/img/piura-aerea.webp', '/img/piura-aerea.webp', '/img/piura-aerea.webp']

function TvStandIn() {
  return (
    <div className="relative aspect-video w-full overflow-hidden rounded-[14px] ring-4 ring-ink" data-testid="vitrina-preview">
      <img src="/img/piura-aerea.webp" alt="" className="h-full w-full object-cover" />
      <span className="absolute bottom-2 left-2 rounded-full bg-white px-2.5 py-1 font-sans text-xs text-ink">Vista previa del televisor</span>
    </div>
  )
}

export default function TuPaginaPreviewPage() {
  const [params] = useSearchParams()
  const ver = params.get('ver') ?? 'pagina'
  const svg = useQrSvg(printedQrText(FEED.shortCode!))
  const sheet = sheetCompanyOf(PRINT_ORIGIN, COMPANY)
  if (ver === 'cartel' || ver === 'tarjetas') {
    if (!svg) return null
    return (
      <div className="bg-white" data-ready="1">
        <style>{'@page { size: A4 portrait; margin: 0; } html, body { margin: 0; background: #fff; }'}</style>
        {ver === 'cartel' ? <PosterA4 company={sheet} svg={svg} /> : <CardSheetA4 company={sheet} svg={svg} />}
      </div>
    )
  }
  return (
      <ToastProvider>
        <div className="min-h-screen bg-background">
          {ver === 'editar' ? (
            <EditarForm inmId={COMPANY.id} company={COMPANY} feed={FEED} onSaved={() => {}} photos={PHOTOS} />
          ) : (
            <TuPaginaView
              company={COMPANY}
              feed={ver === 'pagina-sin-negocio' ? { ...FEED, extras: false } : FEED}
              stats={{ qrVisits: 26, pageVisits: 140 }}
              origin="https://oqupa.com"
              printOn
              onSaveVitrina={async () => {}}
              onCopied={() => {}}
              vitrinaPreview={<TvStandIn />}
            />
          )}
          {ver === 'imprimir' && <ImprimirQrDialog open onClose={() => {}} company={COMPANY} shortCode={FEED.shortCode!} />}
        </div>
      </ToastProvider>
  )
}
