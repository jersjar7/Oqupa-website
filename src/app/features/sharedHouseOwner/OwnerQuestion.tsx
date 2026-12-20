// PUB-41 — «¿Eres el dueño de esta casa?» (concept D12 w-pubdup-owner) and
// «Confirma que eres tú» (D13 w-pubdup-owner-dni). Shown after Ubicación to a
// Dueño directo whose house is already offered by asesores (spec 02 §2.3).
//
// The DNI + selfie check is the server's (PUB-34, Didit — not built), so these
// screens only take what to show and what each button does: nothing here
// starts a check, and nothing reaches them while `sharedHouseOwner` is off.
import { BadgeCheck, Clock, CreditCard, ScanFace, ShieldCheck } from 'lucide-react'
import { Button, Modal } from '@/app/components/ui'
import { FOCUS_RING } from '@/app/components/ui/states'
import { HouseMatchCard, SharedHelpLink } from '@/app/features/publicar/sharedHouse/CasaYaEnOqupa'
import type { HouseMatch, HouseView } from '@/app/features/publicar/sharedHouse/houseMatch'
import type { Deal } from '@/app/features/publicar/wizardModel'
import { CONFIRM_IDENTITY_WORDS as ID, OWNER_QUESTION_WORDS as W, offeredBySubtitle } from './ownerWords'

const LINK = `inline-flex min-h-11 items-center rounded-md font-sans text-[15px] font-medium text-secondary hover:text-green-d lg:text-[15.5px] ${FOCUS_RING}`

/** D12's left column (and, on a phone, the whole page). */
export function OwnerQuestion({ match, view, typeWord, deal, why, asesoresCount }: {
  match: HouseMatch
  view: HouseView | null
  typeWord: string
  deal: Deal | null
  /** «Coinciden 3 fotos, el lugar y los metros» */
  why: string
  /** How many asesores already offer it. */
  asesoresCount: number
}) {
  return (
    <section aria-labelledby="dueno-titulo">
      <h1 id="dueno-titulo" className="font-serif text-[27px] font-normal leading-[33px] text-ink lg:text-[34px] lg:leading-10">
        {W.title}
      </h1>
      <p className="mt-1 max-w-[560px] text-[15.5px] leading-[22px] text-ink-secondary lg:mt-2 lg:text-base">
        {offeredBySubtitle(asesoresCount)}
      </p>
      <HouseMatchCard match={match} view={view} typeWord={typeWord} deal={deal} why={why} />
      <ul className="mt-4 flex max-w-[560px] flex-col gap-3 rounded-card bg-green-soft px-4 py-4 lg:mt-5 lg:px-[18px]">
        {W.info.map((line, i) => {
          const Icon = i === 0 ? BadgeCheck : Clock
          return (
            <li key={line} className="flex items-start gap-3 text-[15px] leading-6 text-ink lg:text-base">
              <Icon aria-hidden="true" className="mt-0.5 h-5 w-5 flex-none text-secondary" strokeWidth={1.9} />
              <span>{line}</span>
            </li>
          )
        })}
      </ul>
      <div><SharedHelpLink /></div>
    </section>
  )
}

/** The foot of D12: «No, es otra casa · lo revisamos», ATRÁS, SÍ, SOY EL DUEÑO. */
export function OwnerQuestionFooter({ onOther, onBack, onYes }: { onOther: () => void; onBack: () => void; onYes: () => void }) {
  const other = (
    <button type="button" onClick={onOther} className={LINK}>
      {W.other}<span className="ml-1 text-sm font-normal text-ink-secondary">· {W.otherNote}</span>
    </button>
  )
  return (
    <>
      <div className="flex w-full flex-col items-stretch gap-1.5 py-3 lg:hidden">
        <Button variant="main" className="h-[52px] w-full" onClick={onYes}>{W.yes}</Button>
        <div className="flex justify-center">{other}</div>
      </div>
      <div className="hidden w-full items-center gap-3 lg:flex">
        {other}
        <span className="flex-1" />
        <Button variant="outline" className="w-[150px]" onClick={onBack}>{W.back}</Button>
        <Button variant="main" className="min-w-[300px]" onClick={onYes}>{W.yes}</Button>
      </div>
    </>
  )
}

/** D13: the window before the check — what it asks for, that the photos are deleted, what waiting means. */
export function ConfirmIdentitySheet({ open, onClose, onContinue, busy = false }: {
  open: boolean
  /** AHORA NO, the (x) and Esc: the listing waits for her DNI. */
  onClose: () => void
  onContinue: () => void
  busy?: boolean
}) {
  const icons = [CreditCard, ScanFace]
  return (
    <Modal isOpen={open} onClose={onClose} title={ID.title} placement="sheet">
      <p className="-mt-1 text-[15px] leading-[22px] text-ink-secondary">{ID.lead}</p>
      <ol className="mt-4 rounded-card border border-border">
        {ID.steps.map((s, i) => {
          const Icon = icons[i]!
          return (
            <li key={s.title} className="flex items-center gap-3.5 border-t border-border px-3.5 py-3 first:border-t-0">
              <span aria-hidden="true" className="flex size-11 flex-none items-center justify-center rounded-[12px] bg-green-soft text-secondary">
                <Icon className="h-[22px] w-[22px]" strokeWidth={1.7} />
              </span>
              <span className="min-w-0">
                <span className="block font-sans text-base font-medium text-ink">{s.title}</span>
                <span className="block text-[15px] leading-5 text-ink-secondary">{s.note}</span>
              </span>
            </li>
          )
        })}
      </ol>
      <p className="mt-3.5 flex items-start gap-3 rounded-[14px] bg-surface-muted px-3.5 py-3 text-[15px] leading-[22px] text-ink">
        <ShieldCheck aria-hidden="true" className="mt-0.5 h-5 w-5 flex-none text-secondary" strokeWidth={1.9} />
        <span>{ID.privacy}</span>
      </p>
      <p className="mt-3.5 text-[15px] leading-[22px] text-ink">{ID.waits}</p>
      <div className="mt-5 grid grid-cols-[1fr_1.5fr] gap-3">
        <Button variant="ghost" onClick={onClose}>{ID.later}</Button>
        <Button variant="main" onClick={onContinue} disabled={busy} aria-busy={busy || undefined}>{ID.go}</Button>
      </div>
    </Modal>
  )
}
