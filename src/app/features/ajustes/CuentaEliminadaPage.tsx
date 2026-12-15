import { Link, Navigate, useLocation } from 'react-router-dom'
import { CircleCheck } from 'lucide-react'
import { Spinner } from '@/app/components/ui'
import { useWebAccountState } from '@/app/features/entrar/webAccount'
import { DESCONECTAR_STEPS } from './desconectar'

/**
 * DISC-11 (W-I10) — Cuenta eliminada: confirms, then IR AL MAPA. An asesor
 * whose WhatsApp Business was connected also sees the four Desconectar taps
 * (ACC-17b): Oqupa has already stopped sending and reading; only the link in
 * his WhatsApp Business is his to remove. The same steps go by email.
 */
export default function CuentaEliminadaPage() {
  const on = useWebAccountState()
  const whatsapp = (useLocation().state as { whatsapp?: unknown } | null)?.whatsapp === true
  if (on === false) return <Navigate to="/explorar" replace />
  if (on === 'loading') return <div className="flex min-h-[50vh] items-center justify-center"><Spinner size="lg" /></div>

  return (
    <div className="mx-auto flex w-full max-w-[520px] flex-col items-center px-4 pb-16 pt-32 text-center sm:pt-40">
      <span className="flex h-20 w-20 items-center justify-center rounded-full bg-green-soft">
        <CircleCheck className="h-10 w-10 text-secondary" strokeWidth={1.8} aria-hidden="true" />
      </span>
      <h1 className="mt-5 font-serif text-[28px] font-normal text-text-primary md:text-[32px]">Tu cuenta se eliminó</h1>
      <p className="mt-2 font-sans text-base text-text-secondary">Gracias por usar Oqupa. Puedes seguir mirando el mapa.</p>

      {whatsapp && (
        <div className="mt-6 w-full rounded-2xl border border-border bg-white p-5 text-left">
          <h2 className="font-serif text-[22px] font-normal leading-tight text-ink">Desconecta Oqupa de tu WhatsApp Business</h2>
          <p className="mt-1 font-sans text-[15px] leading-[21px] text-text-secondary">
            Oqupa ya no envía ni lee mensajes de tu número. Quita el vínculo en tu teléfono:
          </p>
          <ol className="mt-3 list-decimal space-y-1.5 pl-5 font-sans text-[15px] leading-[21px] text-ink marker:text-ink-secondary">
            {DESCONECTAR_STEPS.map((s) => <li key={s}>{s}</li>)}
          </ol>
          <p className="mt-3 font-sans text-[15px] leading-[21px] text-text-secondary">Te enviamos estos pasos también por correo.</p>
        </div>
      )}

      <Link
        to="/explorar"
        className="mt-8 inline-flex h-12 items-center justify-center rounded-full bg-secondary px-8 font-sans text-base font-bold uppercase tracking-[1px] text-white transition-colors hover:bg-green-d"
      >
        Ir al mapa
      </Link>
    </div>
  )
}
