// NEG-44 — F84 «No figuras como representante» (Web PDF p. 398; the app's H20): the person is not the RUC's legal
// representative. Who is (initials only, never a name) and a link for that person to verify with their own account.
// BUILT, NOT REACHED: the server does not yet tell the page who figures, and the link for the other person needs a
// server flow that does not exist (the team's RUC decision stays on the case, spec 18). See the verification doc.
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Copy, IdCard, MessageCircle } from 'lucide-react'
import { NOT_REP_WORDS } from './identityWords'

/** «María Pérez Ríos» → «M. P. R.» — the only form of a name that ever shows. */
export function initialsOf(name: string): string {
  return name.trim().split(/\s+/).filter(Boolean).map((w) => `${w.charAt(0).toLocaleUpperCase('es-PE')}.`).join(' ')
}

export const whatsappLink = (link: string, name: string): string =>
  `https://wa.me/?text=${encodeURIComponent(`Verifica ${name} en Oqupa con tu cuenta: ${link}`)}`

const BTN = 'flex min-h-[48px] items-center justify-center gap-2 rounded-full px-5 font-sans text-sm font-bold uppercase tracking-[1px]'

interface Props { ruc: string; name: string; role: string; initials: string; link: string; onLater: () => void }

export default function NotRepresentativeCard({ ruc, name, role, initials, link, onLater }: Props) {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try { await navigator.clipboard.writeText(link); setCopied(true) } catch { setCopied(false) }
  }
  return (
    <section className="w-full max-w-[540px] rounded-[24px] bg-white px-6 py-8 text-center shadow-light sm:px-8" aria-labelledby="idnotrep-title">
      <span aria-hidden="true" className="mx-auto flex size-14 items-center justify-center rounded-full bg-surface-muted text-ink-secondary"><IdCard className="h-6 w-6" /></span>
      <h1 id="idnotrep-title" className="text-balance mt-4 font-serif text-[28px] font-normal leading-[34px] text-ink">{NOT_REP_WORDS.title}</h1>
      <p className="mt-2 font-sans text-[15px] leading-[22px] text-ink-secondary">{NOT_REP_WORDS.body(ruc, name)}</p>
      <div className="mt-4 rounded-[16px] border border-separator px-4 py-3 text-left">
        <p className="font-sans text-xs font-medium uppercase tracking-[0.6px] text-ink-secondary">{NOT_REP_WORDS.who}</p>
        <p className="mt-0.5 font-sans text-[15px] text-ink">{role} · {initials}</p>
      </div>
      <div className="mt-4 flex flex-col gap-3 sm:flex-row">
        <button type="button" onClick={copy} className={`${BTN} flex-1 border-[1.5px] border-secondary bg-white text-secondary hover:bg-green-soft`}>
          <Copy aria-hidden="true" className="h-4 w-4" /> {copied ? NOT_REP_WORDS.copied : NOT_REP_WORDS.copy}
        </button>
        <a href={whatsappLink(link, name)} target="_blank" rel="noopener noreferrer" className={`${BTN} flex-1 bg-secondary text-white hover:bg-green-d`}>
          <MessageCircle aria-hidden="true" className="h-4 w-4" /> {NOT_REP_WORDS.send}
        </a>
      </div>
      <Link to="/app" onClick={onLater} className="mt-3 inline-flex min-h-11 items-center font-sans text-sm font-bold uppercase tracking-[1px] text-secondary">{NOT_REP_WORDS.later}</Link>
    </section>
  )
}
