// PUB-21 — «La casa ya está en Oqupa» on the website: concept D4 (w-pubdup)
// and its phone version (m-w-pubdup). Shown after Ubicación when the server
// says the house is already on Oqupa and some of her photos are already in
// it: joining needs her own photos.
//
// PUB-21b: the link «Cómo funciona una casa compartida» (C39, its own page
// now), and the card shared with D9 (HouseMatchCard). «Soy el dueño» waits on
// the owner check (PUB-34).
import { useEffect, useState } from 'react'
import { House, Images, Users } from 'lucide-react'
import { Avatar, Button, PhotoOverlayBadge } from '@/app/components/ui'
import { FOCUS_RING } from '@/app/components/ui/states'
import { card as cardUrl, thumbnail } from '@/lib/imageUrl'
import type { Deal } from '../wizardModel'
import { priceLine, reasonsLine, sideShown, type HouseMatch, type HouseView, type OfferRow } from './houseMatch'
import { SHARED_HELP_PATH } from '@/app/features/sharedHouses/sharedHelp'
import { usePhoneSharedHouses } from '@/app/features/sharedHouses/phoneSharedHouses'

const LABEL = 'font-sans text-sm font-medium uppercase tracking-[0.6px] text-ink-secondary'

function usePhotoUrls(files: File[]): string[] {
  const [urls, setUrls] = useState<string[]>([])
  useEffect(() => {
    const made = files.map((f) => URL.createObjectURL(f))
    setUrls(made)
    return () => made.forEach((u) => URL.revokeObjectURL(u))
  }, [files])
  return urls
}

export interface CasaYaEnOqupaProps {
  match: HouseMatch
  /** The house's public documents, or null when they could not be read. */
  view: HouseView | null
  /** Her photos that are already in the house. */
  matchingFiles: File[]
  /** "Casa", "Departamento"… */
  typeWord: string
  deal: Deal | null
}

/** The house the server matched: its photo, «Desde …», the facts, the side and why it matched (D4, D9). */
export function HouseMatchCard({ match, view, typeWord, deal, why }: {
  match: HouseMatch
  view: HouseView | null
  typeWord: string
  deal: Deal | null
  why: string
}) {
  const side = sideShown(match, deal)
  // VAR-13 (switch phoneSharedHouses): the phone card is the drawn one — photo on top, badge and metres on it.
  const drawn = usePhoneSharedHouses()
  const price = side ? priceLine(side) : null
  // A number never wraps away from its unit.
  const facts = [typeWord, match.distrito, view?.bedrooms ? `${view.bedrooms}\u00a0hab.` : null].filter(Boolean).join(' · ')
  const area = view?.areaM2 ? `${view.areaM2.toLocaleString('en-US')}\u00a0m²` : null
  return (
    <article className={`mt-3.5 flex max-w-[560px] overflow-hidden rounded-card bg-white shadow-card lg:mt-5 lg:flex-row ${drawn ? 'flex-col' : ''}`}>
      {/* Phone (m-w-pubdup): the photo on top, full width, with «Lo ofrecen N» on it. */}
      <div className={`relative flex-none bg-surface-muted lg:h-[170px] lg:w-[220px] ${drawn ? 'h-[150px] w-full' : 'h-[118px] w-[118px]'}`}>
        {match.leadPhoto && <img src={cardUrl(match.leadPhoto)} alt="" className="h-full w-full object-cover" />}
        {side && side.count > 1 && (
          <span className={`absolute bottom-2.5 left-2.5 ${drawn ? '' : 'hidden lg:block'}`}>
            <PhotoOverlayBadge>
              <Users aria-hidden="true" className="h-[13px] w-[13px]" strokeWidth={2} />
              Lo ofrecen {side.count}
            </PhotoOverlayBadge>
          </span>
        )}
      </div>
      <div className="min-w-0 flex-1 px-3.5 py-3 lg:px-[18px] lg:py-4">
        {price && <p className="font-sans text-base font-bold text-ink lg:text-[19px]">{price}</p>}
        {(facts || area) && (
          <p className="text-sm leading-5 text-ink">
            {facts}
            {area && <span className={drawn ? '' : 'hidden lg:inline'}>{facts ? ' · ' : ''}{area}</span>}
          </p>
        )}
        {side && <p className={`${LABEL} mt-1.5 text-xs ${drawn ? '' : 'hidden lg:block'}`}>{side.deal === 'venta' ? 'Venta' : 'Alquiler'}</p>}
        <p className="mt-2 flex items-start gap-1.5 text-sm leading-5 text-ink lg:mt-3">
          <Images aria-hidden="true" className="mt-0.5 h-4 w-4 flex-none text-secondary" strokeWidth={2} />
          <span>{why}</span>
        </p>
      </div>
    </article>
  )
}

/** «Cómo funciona una casa compartida» (C39), in a new tab so the draft screen stays as it is. */
export function SharedHelpLink() {
  return (
    <a
      href={SHARED_HELP_PATH}
      target="_blank"
      rel="noopener"
      className={`mt-4 inline-flex min-h-11 items-center rounded-md font-sans text-[15px] font-medium text-secondary underline underline-offset-[3px] hover:text-green-d lg:mt-5 ${FOCUS_RING}`}
    >
      Cómo funciona una casa compartida
    </a>
  )
}

/** The left column (and, on a phone, the whole page). */
export function CasaYaEnOqupa({ match, view, matchingFiles, typeWord, deal }: CasaYaEnOqupaProps) {
  const urls = usePhotoUrls(matchingFiles)
  const why = reasonsLine(match.reasons, matchingFiles.length)

  return (
    <section aria-labelledby="casa-ya-titulo">
      <h1 id="casa-ya-titulo" className="font-serif text-[27px] font-normal leading-[33px] text-ink lg:text-[34px] lg:leading-10">
        Usa tus propias fotos
      </h1>
      <p className="mt-1 max-w-[560px] text-[15.5px] leading-[22px] text-ink-secondary lg:mt-2 lg:text-base">
        Algunas fotos ya están en otra publicación de esta casa. Si es la misma, cámbialas por fotos tuyas
        <span className="hidden lg:inline"> y la ofreces junto a ellos</span>.
      </p>

      <HouseMatchCard match={match} view={view} typeWord={typeWord} deal={deal} why={why} />

      {urls.length > 0 && (
        <>
          <h2 className={`${LABEL} mb-2 mt-4 lg:mb-2.5 lg:mt-[22px]`}>Tus fotos que coinciden</h2>
          <ul className="flex flex-wrap gap-2 lg:gap-2.5">
            {urls.map((u, i) => (
              <li key={u} className="relative h-[72px] w-[72px] overflow-hidden rounded-[12px] lg:h-24 lg:w-24">
                <img src={u} alt={`Tu foto que coincide ${i + 1}`} className="h-full w-full object-cover" />
                <span aria-hidden="true" className="absolute inset-0 rounded-[12px] inset-ring-[3px] inset-ring-primary" />
              </li>
            ))}
          </ul>
        </>
      )}
      <div><SharedHelpLink /></div>
    </section>
  )
}

function OfferLine({ row }: { row: Pick<OfferRow, 'name' | 'company' | 'photoKey' | 'price'> & { sub?: string } }) {
  const owner = row.name === 'Dueño directo'
  return (
    <li className="flex min-h-[56px] items-center gap-3 border-t border-border py-2 first:border-t-0">
      {owner ? (
        <span aria-hidden="true" className="flex size-9 flex-none items-center justify-center rounded-full bg-green-soft text-secondary">
          <House className="h-[18px] w-[18px]" strokeWidth={1.9} />
        </span>
      ) : (
        <Avatar name={row.name} size={36} square={row.company} photoUrl={row.photoKey ? thumbnail(row.photoKey) : undefined} />
      )}
      <div className="min-w-0 flex-1">
        <p className="truncate font-sans text-[15px] font-medium text-ink">{row.name}</p>
        {row.sub && <p className="truncate text-sm text-ink-secondary">{row.sub}</p>}
      </div>
      {row.price && <span className="flex-none font-sans text-[15px] font-medium text-ink">{row.price}</span>}
    </li>
  )
}

/** «Así se verá»: the house's offers on her side, and hers (computer only, as drawn). */
export function AsiSeVera({ count, rows, you }: {
  /** Offers on her side today, before hers. */
  count: number
  rows: OfferRow[]
  you: { byLine: string; price: string | null }
}) {
  return (
    <div>
      <p className={`${LABEL} mb-2.5`}>Así se verá</p>
      <div className="rounded-card bg-white p-4 shadow-card">
        <p className="font-sans text-[15.5px] font-medium text-ink">Lo ofrecen {count + 1}</p>
        <ul className="mt-1">
          {rows.map((r) => <OfferLine key={r.listingId} row={r} />)}
          <OfferLine row={{ name: 'Tú', company: false, photoKey: null, price: you.price, sub: you.byLine }} />
        </ul>
      </div>
    </div>
  )
}

const LINK = `inline-flex min-h-11 items-center rounded-md font-sans text-[15px] font-medium text-secondary hover:text-green-d lg:text-[15.5px] ${FOCUS_RING}`

/** The foot of D4: «Es otra casa · lo revisamos», ATRÁS, ES LA MISMA: CAMBIAR FOTOS. */
export function CasaYaEnOqupaFooter({ onOther, onBack, onSame }: { onOther: () => void; onBack: () => void; onSame: () => void }) {
  const other = (
    <button type="button" onClick={onOther} className={LINK}>
      Es otra casa<span className="ml-1 text-sm font-normal">· lo revisamos</span>
    </button>
  )
  return (
    <>
      {/* Phone (m-w-pubdup): the action on top, the other answer under it. */}
      <div className="flex w-full flex-col items-stretch gap-1.5 py-3 lg:hidden">
        <Button variant="main" className="h-[52px] w-full" onClick={onSame}>Es la misma: cambiar fotos</Button>
        <div className="flex justify-center">{other}</div>
      </div>
      {/* Computer (w-pubdup). */}
      <div className="hidden w-full items-center gap-3 lg:flex">
        {other}
        <span className="flex-1" />
        <Button variant="outline" className="w-[150px]" onClick={onBack}>Atrás</Button>
        <Button variant="main" className="min-w-[300px]" onClick={onSame}>Es la misma: cambiar fotos</Button>
      </div>
    </>
  )
}
