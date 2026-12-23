// NEG-28 / NEG-32 — the small pieces the review step and «Renueva tu plan» share.
import { Link } from 'react-router-dom'
import { BookOpen, Lock } from 'lucide-react'
import { Button } from '@/app/components/ui'
import { initialsName } from '@/app/features/companyPages/lib/publicPages'

export const LABEL = 'font-sans text-[13px] font-medium uppercase tracking-[0.5px] text-ink-secondary'
export const CARD = 'rounded-2xl bg-white p-5 shadow-[0_2px_16px_rgba(0,0,0,0.06)]'

export const initialsOf = (name: string) => initialsName(name).split(/\s+/).filter(Boolean).slice(0, 2).map((w) => (Array.from(w)[0] ?? '').toUpperCase()).join('')

export function PayArea({ opening, onPay }: { opening: boolean; onPay: () => void }) {
  return (
    <div className="flex flex-col items-stretch">
      <Button variant="main" className="w-full sm:max-w-[300px]" isLoading={opening} onClick={onPay}>
        {!opening && <Lock aria-hidden="true" className="h-[18px] w-[18px] shrink-0" strokeWidth={2.2} />}
        Continuar al pago
      </Button>
      {opening && <span role="status" className="mt-2 text-center sm:max-w-[300px] font-sans text-[15px] leading-5 text-ink-secondary">Abriendo el pago seguro…</span>}
      <p className="mt-3 flex flex-wrap items-center gap-x-1.5 gap-y-1 font-sans text-xs text-ink-secondary max-sm:flex-col max-sm:gap-y-1.5">
        <span>Pago seguro con Stripe · Cancela cuando quieras<span className="max-sm:hidden"> ·</span></span>
        <Link to="/libro-de-reclamaciones" className="inline-flex items-center gap-1 underline-offset-2 hover:underline">
          <BookOpen aria-hidden="true" className="h-3.5 w-3.5" />
          Libro de Reclamaciones
        </Link>
      </p>
    </div>
  )
}
