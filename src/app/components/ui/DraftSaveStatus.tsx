import { useEffect, useState } from 'react'
import { AlertCircle, CloudCheck, WifiOff } from 'lucide-react'
import { InlineSpinner } from './states'

export type DraftStatus = 'idle' | 'saving' | 'saved' | 'offline' | 'error'

/** "Borrador guardado" fades after this long (board b-w-progress). */
export const DRAFT_SAVED_FADE_MS = 2000

interface DraftSaveStatusProps {
  status: DraftStatus
  onRetry?: () => void
  className?: string
  /** /components page: keep "Borrador guardado" on screen instead of fading it. */
  keepVisible?: boolean
}

/**
 * The draft saving itself (UI-03, board b-w-progress). The draft saves 1 s
 * after the last change (`useDebouncedSave` in the caller); this line says
 * where that stands: Guardando…, Borrador guardado (fades after 2 s), Lo
 * guardamos al volver (offline), or No se pudo guardar · Reintentar.
 */
export default function DraftSaveStatus({ status, onRetry, className = '', keepVisible = false }: DraftSaveStatusProps) {
  const [faded, setFaded] = useState(false)
  useEffect(() => {
    setFaded(false)
    if (status !== 'saved' || keepVisible) return
    const t = setTimeout(() => setFaded(true), DRAFT_SAVED_FADE_MS)
    return () => clearTimeout(t)
  }, [status, keepVisible])

  let content = null
  if (status === 'saving') content = <><InlineSpinner size={16} className="text-secondary" />Guardando…</>
  else if (status === 'saved') content = <><CloudCheck aria-hidden="true" className="h-[18px] w-[18px] text-secondary" />Borrador guardado</>
  else if (status === 'offline') content = <><WifiOff aria-hidden="true" className="h-[18px] w-[18px]" />Lo guardamos al volver</>
  else if (status === 'error')
    content = (
      <>
        <AlertCircle aria-hidden="true" className="h-[18px] w-[18px]" />
        <span className="whitespace-nowrap">No se pudo guardar ·</span>
        <button
          type="button"
          onClick={onRetry}
          className="cursor-pointer underline underline-offset-[3px] rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-error"
        >
          Reintentar
        </button>
      </>
    )

  return (
    <div role="status" aria-live="polite" className={className}>
      {content && (
        <span
          data-draft={status}
          data-faded={faded ? 'true' : 'false'}
          className={`inline-flex flex-wrap items-center gap-x-2 gap-y-1 font-sans text-base transition-opacity duration-500 ${
            status === 'error' ? 'text-error-strong' : 'text-ink-secondary'
          } ${faded ? 'opacity-0' : 'opacity-100'}`}
        >
          {content}
        </span>
      )}
    </div>
  )
}
