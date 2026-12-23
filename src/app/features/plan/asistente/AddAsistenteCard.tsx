// ASI-18 (J43) — «Agrega la asistente» on the Plan page of a team that has not added her. The price is what the server's
// preview says for the asesores who would get her (`monthlyCents`, IGV inside); `unitCents` is one asesor's. «aprox. S/. …» goes
// beside both (DEC-4). Opens «¿Quién tendrá asistente?» (NEG-29). The website only: the apps never show this.
import { useNavigate } from 'react-router-dom'
import { Sparkles } from 'lucide-react'
import { Button } from '@/app/components/ui'
import { usdText } from '@/app/features/negocioActivar/price'
import AsistenteSample from './AsistenteSample'

export const ADD_ASISTENTE_PATH = '/negocio/asistente'

interface Props {
  /** Asesores who would get her; 0 when unknown. */
  count: number
  /** La asistente for all of them a month (US$ cents); null when the preview failed. */
  monthlyCents: number | null
  unitCents: number
  soles: (cents: number) => string | null
}

export default function AddAsistenteCard({ count, monthlyCents, unitCents, soles }: Props) {
  const navigate = useNavigate()
  const total = monthlyCents !== null && count > 0
  return (
    <section aria-label="Agrega la asistente" className="rounded-2xl bg-white p-6 shadow-[0_2px_16px_rgba(0,0,0,0.06)]">
      <div className="grid gap-5 sm:grid-cols-[minmax(0,1fr)_minmax(0,200px)] sm:items-center">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 font-serif text-[20px] font-normal leading-7 text-ink">
            <span aria-hidden="true" className="flex size-7 items-center justify-center rounded-full bg-green-soft text-green-d"><Sparkles className="h-4 w-4" strokeWidth={1.8} /></span>
            Agrega la asistente
          </h2>
          <p className="mt-2 font-sans text-[13px] leading-[18px] text-ink">Cada asesor tiene una asistente que responde a sus compradores por WhatsApp y agenda visitas.</p>
          {total ? (
            <>
              <p className="mt-3 flex flex-wrap items-baseline gap-x-2"><span className="font-serif text-[26px] font-normal leading-8 text-ink">{usdText(monthlyCents)}</span><span className="font-sans text-xs text-ink-secondary">al mes por tus {count} {count === 1 ? 'asesor' : 'asesores'}</span></p>
              <p className="font-sans text-xs text-ink-secondary">{soles(monthlyCents) ? `${soles(monthlyCents)} al mes · ` : ''}{usdText(unitCents)} por asesor</p>
            </>
          ) : (
            <p className="mt-3 font-sans text-[13px] text-ink">{usdText(unitCents)} al mes por asesor{soles(unitCents) ? ` · ${soles(unitCents)}` : ''}</p>
          )}
          <Button variant="main" className="mt-4 max-sm:w-full" onClick={() => navigate(ADD_ASISTENTE_PATH)}>Agregar la asistente</Button>
        </div>
        <AsistenteSample className="max-sm:order-first" />
      </div>
    </section>
  )
}
