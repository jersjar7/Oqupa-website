// PUB-41 — what Mis propiedades says about the owner of a shared house:
//   E22 w-owner-waiting   «Esperando tu DNI», its lines and CONFIRMAR CON MI DNI
//   E20 w-status-reserved the confirmed owner's Reservada covers the whole house
//   E21 w-stillreserved   «¿Sigue reservado?» as a card above the table
// Data and actions come in as props; the server's owner check and house-wide
// reservation do not exist yet (PUB-34), so no table row passes them today.
import { BadgeCheck } from 'lucide-react'
import { Button } from '@/app/components/ui'
import { imageUrl } from '@/lib/imageUrl'
import { STILL_RESERVED_WORDS as SR, WAITING_DNI_WORDS as WD } from './ownerWords'

/** The grey chip «● ESPERANDO TU DNI» — grey like every state without contacts, never red. */
export function WaitingDniChip() {
  return (
    <span className="inline-flex h-[30px] flex-none items-center gap-1.5 self-start whitespace-nowrap rounded-full bg-surface-muted px-2.5 font-sans text-[11.5px] font-medium uppercase tracking-[0.8px] text-ink">
      <span aria-hidden="true" className="size-2 flex-none rounded-full bg-ink-secondary" />
      {WD.chip}
    </span>
  )
}

/** Under the chip: that it is not on the map, and when it turns off. */
export function WaitingDniLines({ deadline }: { deadline: string | null }) {
  return (
    <>
      <p className="mt-1.5 max-w-[260px] text-[12.5px] leading-[17px] text-ink">{WD.line}</p>
      {deadline && <p className="mt-1.5 max-w-[260px] text-[12.5px] leading-[17px] text-ink-secondary">{deadline}</p>}
    </>
  )
}

export function ConfirmWithDniButton({ onClick, busy = false }: { onClick: () => void; busy?: boolean }) {
  return <Button variant="main" size="sm" onClick={onClick} disabled={busy} aria-busy={busy || undefined} className="max-lg:flex-1">{WD.action}</Button>
}

/** «✓ Todo el departamento: nadie recibe contactos nuevos» (+ the day she is asked again). */
export function WholeHouseReservedLines({ line, askAgain }: { line: string; askAgain: string | null }) {
  return (
    <>
      <p className="mt-1.5 flex items-start gap-1.5 text-[13px] font-medium leading-[18px] text-green-d">
        <BadgeCheck aria-hidden="true" className="mt-px h-[15px] w-[15px] flex-none" strokeWidth={2.2} />
        <span>{line}</span>
      </p>
      {askAgain && <p className="mt-1.5 text-[13px] leading-[18px] text-ink-secondary">{askAgain}</p>}
    </>
  )
}

/** E21: the question card at the top of Mis propiedades. */
export function StillReservedCard({ photo, summary, body, rental, saving, onAvailable, onClosed, onStill }: {
  photo: string | null
  summary: string
  body: string
  rental: boolean
  saving: boolean
  onAvailable: () => void
  onClosed: () => void
  onStill: () => void
}) {
  return (
    <section
      aria-labelledby="sigue-reservado-titulo"
      className="mb-4 mt-5 flex flex-col gap-3 rounded-card bg-green-soft px-4 py-4 sm:px-5 lg:flex-row lg:items-center lg:gap-4"
    >
      <div className="flex min-w-0 flex-1 items-center gap-3.5 sm:gap-4">
        {photo
          ? <img src={imageUrl.thumbnail(photo)} alt="" className="size-[60px] flex-none rounded-[14px] object-cover sm:size-[72px]" />
          : <span aria-hidden="true" className="size-[60px] flex-none rounded-[14px] bg-surface-strong sm:size-[72px]" />}
        <div className="min-w-0">
          <h2 id="sigue-reservado-titulo" className="mb-0.5 font-serif text-[20px] font-normal leading-[26px] text-ink">{SR.title}</h2>
          <p className="text-sm leading-5 text-ink">{summary}</p>
          <p className="mt-1 text-pretty text-sm leading-5 text-ink">{body}</p>
        </div>
      </div>
      <div className="flex flex-none flex-col gap-2.5 sm:flex-row">
        <Button variant="outline" size="sm" onClick={onAvailable} disabled={saving} className="bg-white max-sm:w-full">{SR.available}</Button>
        <Button variant="outline" size="sm" onClick={onClosed} disabled={saving} className="bg-white max-sm:w-full">{SR.closed(rental)}</Button>
        <Button variant="main" size="sm" onClick={onStill} disabled={saving} aria-busy={saving || undefined} className="max-sm:w-full">{SR.yes}</Button>
      </div>
    </section>
  )
}
