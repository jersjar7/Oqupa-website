// PUB-16 — one asesor who offered help, on "Asesores interesados" (concept
// w-interested; the app's realtor_claim_card.dart). Initials, name, who he
// works for and when he offered, then ELEGIR A MIGUEL (or CAMBIAR A …) and
// WHATSAPP — WhatsApp instead of the concept's VER PERFIL, as the app decided:
// there is no asesor profile page yet. The two stack full width: side by side
// they cut a long first name.
import { CheckCircle2, Clock } from 'lucide-react'
import Button from '@/app/components/ui/Button'
import { WhatsAppGlyph } from '@/app/features/share/WhatsAppGlyph'
import { waLink } from '@/app/features/visitas/whatsapp'
import { ASESOR_COPY, firstName, fullName, offeredAgo, worksFor, type CardMode, type ClaimLike } from '../lib/asesorChoice'
import AsesorMonogram from './AsesorMonogram'

interface Props {
  claim: ClaimLike
  mode: CardMode
  declined?: boolean
  onChoose?: () => void
  onStop?: () => void
}

const OUTLINE_LINK =
  'inline-flex h-[46px] w-full items-center justify-center gap-2 rounded-full bg-white px-5 font-sans text-sm font-bold uppercase tracking-[1px] text-secondary inset-ring-[1.5px] inset-ring-secondary transition-colors hover:bg-green-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary focus-visible:ring-offset-2'

export default function InterestedAsesorCard({ claim, mode, declined = false, onChoose, onStop }: Props) {
  const first = firstName(claim.realtorName)
  const chosen = mode === 'chosen'
  const pending = mode === 'pending' || mode === 'pending-choose'
  const phone = claim.realtorPhone.replace(/[^\d+]/g, '')
  const greeting = `Hola ${fullName(claim.realtorName)}, vi que te ofreciste a ayudarme con mi anuncio en Oqupa. Me gustaría hablar contigo.`

  return (
    <article
      data-testid="asesor-card"
      data-mode={declined ? 'declined' : mode}
      // Every card carries the 2 px border, transparent unless chosen, so the
      // chosen card's content does not shift (as in the app).
      className={`flex h-full flex-col rounded-[20px] border-2 bg-white p-5 shadow-light ${chosen ? 'border-secondary' : 'border-transparent'} ${declined ? 'opacity-55' : ''}`}
    >
      <div className="flex items-start gap-3.5">
        <AsesorMonogram name={claim.realtorName} size={56} />
        <div className="min-w-0">
          <h3 className="font-sans text-lg font-medium leading-6 text-ink [overflow-wrap:anywhere]">{fullName(claim.realtorName)}</h3>
          <p className="mt-0.5 text-[15px] leading-5 text-ink-secondary">{worksFor(claim.realtorBusinessName)}</p>
          <p className="text-[15px] leading-5 text-ink-secondary">{ASESOR_COPY.offered(offeredAgo(claim.claimedAt))}</p>
        </div>
      </div>

      {(chosen || pending) && !declined && (
        <div className="mt-4 flex items-start gap-2">
          {chosen
            ? <CheckCircle2 aria-hidden="true" className="mt-px h-5 w-5 shrink-0 text-secondary" />
            : <Clock aria-hidden="true" className="mt-px h-5 w-5 shrink-0 text-ink-secondary" />}
          <div>
            <p className={`font-sans text-[15px] font-medium leading-5 ${chosen ? 'text-secondary' : 'text-ink'}`}>
              {chosen ? ASESOR_COPY.worksWithName(first) : ASESOR_COPY.invitedName(first)}
            </p>
            {!chosen && <p className="text-sm leading-5 text-ink-secondary">{ASESOR_COPY.waitsForAnswer}</p>}
          </div>
        </div>
      )}

      {!declined && (
        // Pinned to the bottom so the buttons line up across a row of cards.
        <div className="mt-auto flex flex-col gap-2 pt-4">
          {onChoose && (mode === 'choose' || mode === 'switch' || mode === 'invite' || mode === 'pending-choose') && (
            <Button variant={mode === 'switch' ? 'outline' : 'main'} size="sm" className="w-full" onClick={onChoose}>
              {mode === 'switch' ? ASESOR_COPY.switchButton(first) : ASESOR_COPY.chooseButton(first)}
            </Button>
          )}
          {phone && (
            <a href={waLink(greeting, phone)} target="_blank" rel="noopener noreferrer" className={OUTLINE_LINK}>
              <WhatsAppGlyph size={18} />
              {ASESOR_COPY.whatsApp}
            </a>
          )}
          {(chosen || pending) && onStop && (
            <Button variant="ghost" size="sm" className="w-full" onClick={onStop}>
              {chosen ? ASESOR_COPY.stopButton(first) : ASESOR_COPY.cancelInvitation}
            </Button>
          )}
        </div>
      )}
    </article>
  )
}
