// DISC-02 — our location card (concept w-locask, m-w-locask), shown before the
// browser's own prompt so the reason always comes first. The browser asks
// only after "Sí, usar mi ubicación"; "Ahora no" never asks.
import { useEffect, useRef } from 'react'
import { LocateFixed } from 'lucide-react'
import Button from '@/app/components/ui/Button'

export const LOCATION_ASK_TITLE = 'Tu ubicación exacta te pertenece'

export default function LocationAskCard({
  onYes, onNo, variant, handle = false,
}: {
  onYes: () => void
  onNo: () => void
  /** 'card' over the map on a computer; 'sheet' at the bottom of a phone. */
  variant: 'card' | 'sheet'
  /** m-w-locask: the little grab bar on top of the sheet. */
  handle?: boolean
}) {
  const yesRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    yesRef.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onNo()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onNo])
  const sheet = variant === 'sheet'
  return (
    <div
      role="dialog"
      aria-modal="false"
      aria-labelledby="locask-title"
      data-testid="location-ask"
      className={`bg-white ${sheet ? 'rounded-t-[22px] px-5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] pt-5 shadow-[0_-8px_28px_rgba(26,26,26,0.16)]' : 'w-[400px] max-w-[calc(100%-32px)] rounded-[22px] p-[22px] shadow-float inset-ring-1 inset-ring-border'}`}
    >
      {sheet && handle && <span aria-hidden="true" data-testid="sheet-handle" className="mx-auto -mt-2 mb-3 block h-[5px] w-10 rounded-full bg-border" />}
      <div className={sheet ? 'flex flex-col' : 'flex gap-3'}>
        <span aria-hidden="true" className={`flex shrink-0 items-center justify-center rounded-full bg-green-soft ${sheet ? 'size-14' : 'size-12'}`}>
          <LocateFixed className="h-6 w-6 text-secondary" strokeWidth={2} />
        </span>
        <div className={sheet ? 'mt-3' : ''}>
          <h2 id="locask-title" className="font-serif text-[22px] font-normal leading-snug text-ink">{LOCATION_ASK_TITLE}</h2>
          <p className="mt-1 text-[15.5px] leading-[22px] text-ink">Para mostrarte propiedades cerca de ti.</p>
          <p className="mt-1.5 text-[15px] leading-5 text-ink-secondary">No guardamos ni compartimos tu ubicación exacta.</p>
        </div>
      </div>
      <div className="mt-4 flex flex-col gap-1.5">
        <Button ref={yesRef} variant="main" size="sm" className="w-full" onClick={onYes}>Sí, usar mi ubicación</Button>
        <Button variant="ghost" size="sm" className="w-full normal-case! tracking-normal! font-medium!" onClick={onNo}>Ahora no</Button>
      </div>
    </div>
  )
}
