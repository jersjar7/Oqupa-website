// STU-WEB-REQ — «Crea con inteligencia artificial» (concept w-ea-consent computer, m-w-ea-consent phone): shown only until her
// consent is recorded (once per account). AUTORIZAR Y CONTINUAR records it on the server with its date and scope; «Ahora no» sends
// nothing anywhere. «Conocer más» opens the privacy page.
import { Link } from 'react-router-dom'
import { ShieldCheck } from 'lucide-react'
import Button from '@/app/components/ui/Button'
import ErrorLine from '@/app/components/ui/ErrorLine'
import Modal from '@/app/components/ui/Modal'
import { FOCUS_RING } from '@/app/components/ui/states'
import { CONSENT } from './videoWords'

export default function ConsentDialog({ open, busy, error, onAuthorize, onNotNow }: { open: boolean; busy: boolean; error: string | null; onAuthorize: () => void; onNotNow: () => void }) {
  return (
    <Modal isOpen={open} onClose={onNotNow} ariaLabel={CONSENT.title} placement="sheet" hideClose>
      <div className="px-1 pb-1 pt-1" data-testid="consent">
        <div className="flex items-center gap-3">
          <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-green-soft text-secondary"><ShieldCheck className="h-5 w-5" /></span>
          <h2 className="font-serif text-[22px] font-normal leading-7 text-ink">{CONSENT.title}</h2>
        </div>
        <p className="mt-4 font-sans text-[15px] leading-6 text-ink">{CONSENT.body}</p>
        <p className="mt-3 font-sans text-[15px] leading-6 text-ink-secondary">{CONSENT.more}</p>
        <Link to="/privacy" target="_blank" className={`mt-3 inline-block rounded font-sans text-[15px] font-medium text-secondary underline underline-offset-2 ${FOCUS_RING}`}>{CONSENT.link}</Link>
        {error && <ErrorLine className="mt-3">{error}</ErrorLine>}
        <Button variant="main" className="mt-5 h-12 w-full" isLoading={busy} onClick={onAuthorize}>{CONSENT.authorize}</Button>
        <button type="button" disabled={busy} onClick={onNotNow} className={`mt-2 flex h-11 w-full cursor-pointer items-center justify-center rounded font-sans text-base font-medium text-secondary hover:underline ${FOCUS_RING}`}>{CONSENT.notNow}</button>
      </div>
    </Modal>
  )
}
