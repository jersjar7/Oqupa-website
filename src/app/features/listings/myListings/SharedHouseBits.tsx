// PUB-21b — Mis propiedades on a house others offer too (concept batch 3):
//   E18 w-stillavail  «¿Sigue disponible?» as a card above the table: SÍ, SIGUE
//                     DISPONIBLE answers it (house.answerCheck, as the email's
//                     SÍ); NO, YA NO opens that row's status menu.
//   E19 w-sharedwho   «Quiénes la ofrecen», from «Miguel y tú» under the chip:
//                     each offer with its price, «Ver perfil» of an asesor or an
//                     inmobiliaria. A private owner is only «Dueño directo».
// «Miguel no me representa» is the confirmed owner's word (PUB-22/PUB-34, no
// server yet): left out until the owner check exists.
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { House } from 'lucide-react'
import Modal from '@/app/components/ui/Modal'
import { Avatar, Button } from '@/app/components/ui'
import { FOCUS_RING } from '@/app/components/ui/states'
import { imageUrl } from '@/lib/imageUrl'
import type { OtherOfferer } from './sharedLines'

export const STILL_AVAILABLE_WORDS = {
  title: '¿Sigue disponible?',
  body: 'Si no respondes dos veces seguidas, tu oferta sale de esta casa. Con NO, eliges el nuevo estado.',
  yes: 'Sí, sigue disponible',
  no: 'No, ya no',
} as const

/** E18: the question card at the top of Mis propiedades. */
export function StillAvailableCard({ photo, summary, saving, onYes, onNo }: {
  photo: string | null
  /** «Casa en Castilla · US$ 96,000 · Lo ofrecen 2» */
  summary: string
  saving: boolean
  onYes: () => void
  onNo: () => void
}) {
  return (
    <section
      aria-labelledby="sigue-disponible-titulo"
      className="mb-4 mt-5 flex flex-col gap-3 rounded-card bg-green-soft px-4 py-4 sm:flex-row sm:items-center sm:gap-4 sm:px-5"
    >
      <div className="flex min-w-0 flex-1 items-center gap-3.5 sm:gap-4">
        {photo
          ? <img src={imageUrl.thumbnail(photo)} alt="" className="size-[60px] flex-none rounded-[14px] object-cover sm:size-[72px]" />
          : <span aria-hidden="true" className="size-[60px] flex-none rounded-[14px] bg-surface-strong sm:size-[72px]" />}
        <div className="min-w-0">
          <h2 id="sigue-disponible-titulo" className="font-serif text-[20px] font-normal leading-[26px] text-ink">{STILL_AVAILABLE_WORDS.title}</h2>
          <p className="text-sm leading-5 text-ink">{summary}</p>
          <p className="mt-1 text-pretty text-sm leading-5 text-ink">{STILL_AVAILABLE_WORDS.body}</p>
        </div>
      </div>
      <div className="flex flex-none flex-col-reverse gap-2.5 sm:flex-row">
        <Button variant="outline" size="sm" onClick={onNo} disabled={saving} className="bg-white max-sm:w-full">{STILL_AVAILABLE_WORDS.no}</Button>
        <Button variant="main" size="sm" onClick={onYes} disabled={saving} aria-busy={saving || undefined} className="max-sm:w-full">{STILL_AVAILABLE_WORDS.yes}</Button>
      </div>
    </section>
  )
}

/** «Asesor independiente · US$ 99,000»: the price never breaks inside. */
function nowrapPrice(line: string) {
  const i = line.indexOf(' · ')
  if (i < 0) return line
  return <>{line.slice(0, i)} · <span className="whitespace-nowrap">{line.slice(i + 3)}</span></>
}

const LINK = `inline-flex min-h-11 flex-none items-center rounded-md px-1 font-sans text-[15px] font-medium text-secondary hover:text-green-d ${FOCUS_RING}`

/** «Ver perfil»: an asesor's public page needs its address (slug), read when the window opens. */
function useProfilePaths(open: boolean, others: OtherOfferer[]): Record<string, string> {
  const [paths, setPaths] = useState<Record<string, string>>({})
  const uids = others.filter((o) => o.kind === 'asesor' && o.uid).map((o) => o.uid!).sort().join(',')
  useEffect(() => {
    if (!open || !uids) return
    let live = true
    void (async () => {
      try {
        const [{ publicPagesService }, { asesorPath }] = await Promise.all([
          import('@/app/features/companyPages/services/publicPagesService'),
          import('@/app/features/companyPages/lib/publicPages'),
        ])
        const found = await publicPagesService.getProfiles(uids.split(','))
        const out: Record<string, string> = {}
        for (const [uid, p] of found) if (p?.slug && /^[a-z0-9-]{1,80}$/.test(p.slug)) out[uid] = asesorPath(p.slug)
        if (live) setPaths(out)
      } catch {
        // No profile address: no «Ver perfil».
      }
    })()
    return () => { live = false }
  }, [open, uids])
  return paths
}

/** E19: «Lo ofrecen N» — her, then the others, newest first. */
export function SharedWhoDialog({ open, onClose, count, place, you, others, yourPhoto }: {
  open: boolean
  onClose: () => void
  /** The house's own count on her side. */
  count: number
  /** «Tu casa en Castilla» */
  place: string
  /** «Dueño directo · US$ 96,000» */
  you: string
  yourPhoto?: string | null
  others: OtherOfferer[]
}) {
  const paths = useProfilePaths(open, others)
  const profileOf = (o: OtherOfferer) => (o.kind === 'company' && o.inmId && /^[A-Za-z0-9_-]{1,128}$/.test(o.inmId)
    ? `/inmobiliaria/${encodeURIComponent(o.inmId)}`
    : o.uid ? paths[o.uid] : undefined)
  return (
    <Modal isOpen={open} onClose={onClose} title={`Lo ofrecen ${count}`} placement="sheet">
      <p className="-mt-1 font-sans text-sm text-ink-secondary">{place}</p>
      <ul className="mt-3">
        <li className="flex min-h-16 items-center gap-3 py-2">
          <Avatar name="Tú" size={44} photoUrl={yourPhoto ? imageUrl.thumbnail(yourPhoto) : undefined} />
          <span className="min-w-0 flex-1">
            <span className="block font-sans text-base font-medium text-ink">Tú</span>
            <span className="block text-sm text-ink-secondary">{nowrapPrice(you)}</span>
          </span>
        </li>
        {others.map((o, i) => {
          const to = profileOf(o)
          return (
            <li key={`${o.name}-${i}`} className="flex min-h-16 items-center gap-3 border-t border-border py-2">
              {o.kind === 'owner' ? (
                <span aria-hidden="true" className="flex size-11 flex-none items-center justify-center rounded-full bg-green-soft text-secondary">
                  <House className="h-5 w-5" strokeWidth={1.9} />
                </span>
              ) : (
                <Avatar name={o.name} size={44} square={o.kind === 'company'} />
              )}
              <span className="min-w-0 flex-1">
                <span className="block truncate font-sans text-base font-medium text-ink">{o.name}</span>
                <span className="block text-sm text-ink-secondary">{nowrapPrice(o.line)}</span>
              </span>
              {to && <Link to={to} className={LINK} aria-label={`Ver perfil de ${o.name}`}>Ver perfil</Link>}
            </li>
          )
        })}
      </ul>
      <p className="mt-2 text-sm text-ink-secondary">Cada uno con sus fotos y su precio. El comprador elige con quién hablar.</p>
    </Modal>
  )
}
