// DISC-02 — Capas del mapa (concept w-x-layers): Mapa or Satélite, and the
// light, Día or Noche. The button sits in the map's controls column; the
// popover opens beside it. The choice is remembered on this browser.
import { useEffect, useRef, useState } from 'react'
import { Layers } from 'lucide-react'
import SegmentedControl from '@/app/components/ui/SegmentedControl'
import { FOCUS_RING } from '@/app/components/ui/states'
import type { MapBase, MapLayersChoice, MapLight } from '@/lib/map/explorar'

const TOKEN = (import.meta.env.VITE_MAPBOX_ACCESS_TOKEN as string | undefined) ?? ''

/** A small picture of Piura in each base map (Mapbox Static Images; the
 *  attribution is on the map beside it). The centre is fixed — never the person. */
export function baseThumbUrl(base: MapBase, token = TOKEN): string {
  const style = base === 'satelite' ? 'satellite-streets-v12' : 'streets-v12'
  return `https://api.mapbox.com/styles/v1/mapbox/${style}/static/-80.6327,-5.1945,13.5,0/132x80@2x?attribution=false&logo=false&access_token=${token}`
}

const BASES: { value: MapBase; label: string }[] = [
  { value: 'mapa', label: 'Mapa' },
  { value: 'satelite', label: 'Satélite' },
]

export default function LayersControl({
  value, onChange, buttonClassName, panelClassName,
}: {
  value: MapLayersChoice
  onChange: (v: MapLayersChoice) => void
  buttonClassName: string
  panelClassName: string
}) {
  const [open, setOpen] = useState(false)
  const wrapRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent | TouchEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false)
        buttonRef.current?.focus()
      }
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('touchstart', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('touchstart', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div ref={wrapRef}>
      <button
        ref={buttonRef}
        type="button"
        aria-label="Capas del mapa"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={buttonClassName}
      >
        <Layers aria-hidden="true" className="h-5 w-5" />
      </button>
      {open && (
        <div role="dialog" aria-label="Capas del mapa" className={`rounded-[20px] bg-white p-[18px] shadow-float inset-ring-1 inset-ring-border ${panelClassName}`}>
          <h2 className="font-sans text-base font-medium text-ink">Capas del mapa</h2>
          <div className="mt-3 flex gap-2.5">
            {BASES.map((b) => {
              const on = value.base === b.value
              return (
                <button
                  key={b.value}
                  type="button"
                  aria-pressed={on}
                  onClick={() => onChange({ ...value, base: b.value })}
                  className={`flex flex-1 cursor-pointer flex-col items-center gap-1.5 rounded-[14px] p-0.5 ${FOCUS_RING}`}
                >
                  <span className={`block h-[74px] w-full overflow-hidden rounded-[12px] bg-surface-muted ${on ? 'ring-[3px] ring-secondary' : 'ring-1 ring-border'}`}>
                    <img src={baseThumbUrl(b.value)} alt="" className="h-full w-full object-cover" />
                  </span>
                  <span className={`font-sans text-[15px] font-medium ${on ? 'text-secondary' : 'text-ink'}`}>{b.label}</span>
                </button>
              )
            })}
          </div>
          <p className="mb-2 mt-4 font-sans text-sm font-medium uppercase tracking-[0.6px] text-ink-secondary">Luz</p>
          <SegmentedControl<MapLight>
            label="Luz del mapa"
            className="w-full"
            options={[{ value: 'dia', label: 'Día' }, { value: 'noche', label: 'Noche' }]}
            value={value.light}
            onChange={(light) => onChange({ ...value, light })}
          />
        </div>
      )}
    </div>
  )
}
