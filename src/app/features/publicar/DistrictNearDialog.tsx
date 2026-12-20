// PE-06 (concept D23 «Ubicación: elegir el distrito»): when Paso 3's point
// gives no district, the owner picks it from the official list of Peru —
// the districts near the point first («CERCA DEL PUNTO»), each with its
// provincia and departamento; the search finds any district of Peru. One
// click chooses and closes; × or Esc closes without choosing. Never typed.
// The app's twin is district_near_sheet.dart.
import { useMemo, useState } from 'react'
import { Search } from 'lucide-react'
import Modal from '@/app/components/ui/Modal'
import { FOCUS_RING } from '@/app/components/ui/states'
import { useNationalDistrictsState } from '@/lib/map/nationalDistricts'
import { LoadFailed } from '@/app/features/inmobiliaria/components/NationalDistrictPicker'
import type { PeruDistrict } from '@/lib/map/peruGeography'

const HEADER = 'pt-3 pb-1 font-sans text-sm font-medium uppercase tracking-[0.5px] text-ink-secondary'

interface Props {
  isOpen: boolean
  latitude: number
  longitude: number
  onPick: (d: PeruDistrict) => void
  onClose: () => void
}

export default function DistrictNearDialog({ isOpen, latitude, longitude, onPick, onClose }: Props) {
  return (
    <Modal isOpen={isOpen} onClose={onClose} title="¿En qué distrito está?" placement="sheet" grabber>
      {isOpen && <Body latitude={latitude} longitude={longitude} onPick={onPick} />}
    </Modal>
  )
}

function Body({ latitude, longitude, onPick }: Omit<Props, 'isOpen' | 'onClose'>) {
  const { names: n, failed, retry } = useNationalDistrictsState()
  const [query, setQuery] = useState('')
  const q = query.trim()
  const codes = useMemo(() => (n ? (q ? n.search(q) : n.nearest(latitude, longitude)) : []), [n, q, latitude, longitude])
  if (!n && failed) return <LoadFailed onRetry={retry} />
  if (!n) return <p className="py-8 text-center text-[15px] text-ink-secondary" role="status">Cargando distritos…</p>

  const pick = (code: string) => {
    const p = n.places.place(code)
    if (p) onPick(p.district)
  }
  return (
    <div className="flex flex-col">
      <label className="flex h-12 items-center gap-2.5 rounded-[14px] bg-white px-3.5 inset-ring-1 inset-ring-separator focus-within:inset-ring-2 focus-within:inset-ring-secondary">
        <Search aria-hidden="true" className="h-5 w-5 shrink-0 text-secondary" strokeWidth={2} />
        <span className="sr-only">Busca un distrito</span>
        <input
          type="search"
          autoComplete="off"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Busca un distrito"
          className="h-full w-full min-w-0 bg-transparent font-sans text-base text-ink outline-none placeholder:text-ink-secondary [&::-webkit-search-cancel-button]:hidden"
        />
      </label>
      <h3 className={HEADER}>{q ? 'Distritos' : 'Cerca del punto'}</h3>
      <div className="max-h-[232px] overflow-y-auto overscroll-contain md:max-h-[320px]">
        {codes.length === 0 ? (
          <p className="py-4 text-[15px] text-ink-secondary">{`Sin resultados para «${q}»`}</p>
        ) : codes.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => pick(c)}
            className={`flex min-h-[52px] w-full cursor-pointer items-center justify-between gap-3 border-b border-border py-1.5 text-left hover:bg-cream-strong ${FOCUS_RING}`}
          >
            <span className="min-w-0">
              <span className="block font-sans text-[15.5px] font-medium text-ink">{n.name(c)}</span>
              <span className="block text-[13px] text-ink-secondary">{n.line(c)}</span>
            </span>
            <span aria-hidden="true" className="size-5 shrink-0 rounded-full bg-white inset-ring-2 inset-ring-separator" />
          </button>
        ))}
      </div>
    </div>
  )
}
