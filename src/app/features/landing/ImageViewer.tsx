// LAND-W — a picture of the product opened larger, over the page (the prototype's view dialog).
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'

type Open = (view: string, label: string) => void
const Ctx = createContext<Open>(() => {})
export const useOpenView = () => useContext(Ctx)

export function ImageViewerProvider({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  const [shown, setShown] = useState<{ view: string; label: string } | null>(null)
  useEffect(() => {
    const d = ref.current
    if (shown && d && !d.open) d.showModal()
  }, [shown])
  return (
    <Ctx.Provider value={(view, label) => setShown({ view, label })}>
      {children}
      <dialog ref={ref} className="view-dialog" aria-label={shown?.label ?? 'Vista del producto'} onClose={() => setShown(null)} onClick={(e) => { if (e.target === ref.current) ref.current?.close() }}>
        <div className="row">
          <strong>{shown?.label}</strong>
          <button type="button" aria-label="Cerrar vista" onClick={() => ref.current?.close()}>×</button>
        </div>
        {shown && <img src={`/landing/views/${shown.view}.webp`} alt={shown.label} />}
      </dialog>
    </Ctx.Provider>
  )
}

/** A button that opens `view` larger; `className` styles it as the prototype's frames. */
export function ViewButton({ view, label, className, children }: { view: string; label: string; className: string; children?: ReactNode }) {
  const open = useOpenView()
  return (
    <button type="button" className={className} onClick={() => open(view, label)}>
      {children ?? <img src={`/landing/views/${view}.webp`} alt={label} loading="lazy" />}
    </button>
  )
}
