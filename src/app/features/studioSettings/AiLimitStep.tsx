import { useState } from 'react'
import { Button } from '@/app/components/ui'
import AiLimitForm from './AiLimitForm'
import { AI_LIMIT_WORDS as W } from './studioSettingsWords'

/**
 * Offered right after the person says yes to the connector (w-ea-conectar-limite): «¿Cuánto puede gastar tu IA cada mes?».
 * It starts at 0. GUARDAR LÍMITE Y CONTINUAR saves it and goes on; ATRÁS returns to the permission; Cancelar cancels the connection.
 * The page that hosts it does the saving and the going on.
 */
export default function AiLimitStep({ onSave, onBack, onCancel, busy = false, error = null }: {
  onSave: (creditsPerMonth: number) => void
  onBack: () => void
  onCancel: () => void
  busy?: boolean
  error?: string | null
}) {
  const [value, setValue] = useState(0)
  return (
    <div className="mx-auto w-full max-w-[560px]">
      <h1 className="font-serif text-[28px] font-normal leading-tight text-ink md:text-[32px]">{W.stepTitle}</h1>
      <p className="mt-1 font-sans text-sm leading-5 text-ink-secondary">{W.stepIntro}</p>
      <div className="mt-5 rounded-2xl bg-white p-5 shadow-light md:p-6">
        <AiLimitForm value={value} onChange={setValue} disabled={busy} />
      </div>
      {error && <p role="alert" className="mt-3 text-sm text-error-strong">{error}</p>}
      <div className="mt-5 flex flex-col gap-3 sm:flex-row">
        <Button type="button" variant="outline" className="w-full sm:flex-1" onClick={onBack} disabled={busy}>{W.back}</Button>
        <Button type="button" variant="main" className="w-full sm:flex-[1.3]" isLoading={busy} disabled={busy} onClick={() => onSave(value)}>{W.saveContinue}</Button>
      </div>
      <div className="mt-3 text-center">
        <button type="button" onClick={onCancel} disabled={busy} className="min-h-11 rounded-sm px-2 font-sans text-[15px] font-medium text-secondary hover:text-secondary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary disabled:opacity-50">{W.cancel}</button>
      </div>
    </div>
  )
}
