// PUB-21b — the other answers to «¿ya está en Oqupa?» after Ubicación
// (concept batch 3; web phone versions are not drawn, so the phone follows
// D4's: the main action on top, the other answer under it):
//   D9  w-pubdup-place     the place and the metres match, no photo in common:
//                          «Esta casa ya está en Oqupa», SÍ, OFRECERLA TAMBIÉN
//                          or «No, es otra casa» (not asked again).
//   D10 w-pubdup-mine      her own listing: «Ya la ofreces», her card, VER LA
//                          PUBLICACIÓN; «Es otra casa · lo revisamos».
//   D11 w-pubdup-mine-team her inmobiliaria's: «{Inmobiliaria} ya la ofrece»
//                          and who attends it.
import { Button, PhotoOverlayBadge } from '@/app/components/ui'
import { FOCUS_RING } from '@/app/components/ui/states'
import { card as cardUrl } from '@/lib/imageUrl'
import type { Deal } from '../wizardModel'
import { HouseMatchCard, SharedHelpLink } from './CasaYaEnOqupa'
import { reasonsLine, type HouseMatch, type HouseView } from './houseMatch'
import type { YourOffer } from './houseService'

const TITLE = 'font-serif text-[27px] font-normal leading-[33px] text-ink lg:text-[34px] lg:leading-10'
const LEAD = 'mt-1 max-w-[680px] text-pretty text-[15.5px] leading-[22px] text-ink-secondary lg:mt-2 lg:text-base'
const LINK = `inline-flex min-h-11 items-center rounded-md font-sans text-[15px] font-medium text-secondary hover:text-green-d lg:text-[15.5px] ${FOCUS_RING}`

/** D9's left column. */
export function EstaCasaYaEsta({ match, view, typeWord, deal }: { match: HouseMatch; view: HouseView | null; typeWord: string; deal: Deal | null }) {
  return (
    <section aria-labelledby="casa-lugar-titulo">
      <h1 id="casa-lugar-titulo" className={TITLE}>Esta casa ya está en Oqupa</h1>
      <p className={LEAD}>La publicaron otros. Si es la misma, la ofreces junto a ellos, con tus fotos y tu precio.</p>
      <HouseMatchCard match={match} view={view} typeWord={typeWord} deal={deal} why={`${reasonsLine(match.reasons, 0)}. Ninguna foto en común.`} />
      <div><SharedHelpLink /></div>
    </section>
  )
}

/** D9's foot: «No, es otra casa», ATRÁS, SÍ, OFRECERLA TAMBIÉN. */
export function EstaCasaYaEstaFooter({ onOther, onBack, onJoin }: { onOther: () => void; onBack: () => void; onJoin: () => void }) {
  const other = <button type="button" onClick={onOther} className={LINK}>No, es otra casa</button>
  return (
    <>
      <div className="flex w-full flex-col items-stretch gap-1.5 py-3 lg:hidden">
        <Button variant="main" className="h-[52px] w-full" onClick={onJoin}>Sí, ofrecerla también</Button>
        <div className="flex justify-center">{other}</div>
      </div>
      <div className="hidden w-full items-center gap-3 lg:flex">
        {other}
        <span className="flex-1" />
        <Button variant="outline" className="w-[150px]" onClick={onBack}>Atrás</Button>
        <Button variant="main" className="min-w-[300px]" onClick={onJoin}>Sí, ofrecerla también</Button>
      </div>
    </>
  )
}

/** D10 / D11: her own offer, or her inmobiliaria's. */
export function YaLaOfreces({ offer, companyName }: { offer: YourOffer; companyName: string | null }) {
  return (
    <section aria-labelledby="ya-la-ofreces-titulo">
      <h1 id="ya-la-ofreces-titulo" className={TITLE}>{companyName ? `${companyName} ya la ofrece` : 'Ya la ofreces'}</h1>
      <p className={LEAD}>
        {companyName
          ? 'Alguien de tu inmobiliaria ya la publicó. No hace falta publicarla otra vez.'
          : 'Esta casa ya está en Mis propiedades. No hace falta publicarla otra vez.'}
      </p>
      <article className="mt-3.5 flex max-w-[560px] overflow-hidden rounded-card bg-white shadow-card lg:mt-5">
        <div className="h-[118px] w-[118px] flex-none bg-surface-muted lg:h-[170px] lg:w-[220px]">
          {offer.photoKey && <img src={cardUrl(offer.photoKey)} alt="" className="h-full w-full object-cover" />}
        </div>
        <div className="min-w-0 flex-1 px-3.5 py-3 lg:px-[18px] lg:py-4">
          {offer.price && <p className="font-sans text-base font-bold text-ink lg:text-[19px]">{offer.price}</p>}
          {offer.facts && <p className="text-sm leading-5 text-ink">{offer.facts}</p>}
          <span className="mt-2 inline-flex">
            <PhotoOverlayBadge tone={offer.status.tone} className="bg-white inset-ring-1 inset-ring-border">
              <span className="sr-only">Estado: </span>
              {offer.status.word}
            </PhotoOverlayBadge>
          </span>
          {offer.line && <p className="mt-2 text-sm leading-5 text-ink-secondary">{offer.line}</p>}
        </div>
      </article>
    </section>
  )
}
/** D10 / D11's foot: «Es otra casa · lo revisamos», ATRÁS, VER LA PUBLICACIÓN (only when it can be opened). */
export function YaLaOfrecesFooter({ onOther, onBack, onOpen }: { onOther: () => void; onBack: () => void; onOpen: (() => void) | null }) {
  const other = (
    <button type="button" onClick={onOther} className={LINK}>
      Es otra casa<span className="ml-1 text-sm font-normal">· lo revisamos</span>
    </button>
  )
  return (
    <>
      <div className="flex w-full flex-col items-stretch gap-1.5 py-3 lg:hidden">
        {onOpen
          ? <Button variant="main" className="h-[52px] w-full" onClick={onOpen}>Ver la publicación</Button>
          : <Button variant="outline" className="h-[52px] w-full" onClick={onBack}>Atrás</Button>}
        <div className="flex justify-center">{other}</div>
      </div>
      <div className="hidden w-full items-center gap-3 lg:flex">
        {other}
        <span className="flex-1" />
        <Button variant="outline" className="w-[150px]" onClick={onBack}>Atrás</Button>
        {onOpen && <Button variant="main" className="min-w-[300px]" onClick={onOpen}>Ver la publicación</Button>}
      </div>
    </>
  )
}
