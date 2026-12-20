// m-w-map-loading — while the map and its pins load on a phone: a quiet grid
// where the map will be and «Cargando el mapa…». The search, the chips and the
// map buttons above it are the real ones and already work.
import { PHONE_EXPLORAR_WORDS } from '@/lib/map/phoneExplorar'

export default function PhoneMapLoading() {
  return (
    <div
      data-testid="phone-map-loading"
      role="status"
      className="absolute inset-0 z-10 bg-surface-muted [background-image:linear-gradient(var(--color-border)_1px,transparent_1px),linear-gradient(90deg,var(--color-border)_1px,transparent_1px)] [background-size:64px_64px]"
    >
      <span className="absolute left-1/2 top-[38%] flex h-9 -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full bg-white px-3.5 font-sans text-sm font-medium text-ink shadow-float">
        <span aria-hidden="true" className="size-3.5 animate-spin rounded-full border-2 border-green-soft2 border-t-secondary" />
        {PHONE_EXPLORAR_WORDS.loadingMap}
      </span>
    </div>
  )
}
