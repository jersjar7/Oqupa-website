// Paso 3 · Ubicación (concept w-x-pub3, m-w-pub3, redesigned 2026-12-11):
// the address, read back in two lines once found; a framed map with the pin
// fixed in its middle; and "Mostrar la dirección exacta" as a card.
//
// The district, provincia and departamento come from the official outlines
// under the pin (ADR-031), never typed; a pin outside every outline asks the
// person to pick from the official list. PE-01 (`peruWide` on): anywhere in
// Peru. PE-04: the official outline anywhere in Peru (only the pin's
// departamento file is fetched), named by its code — never Google's names;
// no answer (no signal) leaves the district empty with «Buscar de nuevo». The map opens where the person is
// when they allow it and are in Piura, but places nothing until they move it
// or choose an address (ADR-043 D6: no silent pin).
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { AlertCircle, MapPin, Search } from 'lucide-react'
import { Button, Switch } from '@/app/components/ui'
import DistrictNearDialog from './DistrictNearDialog'
import { FIELD_FOCUS, FOCUS_RING } from '@/app/components/ui/states'
import { useListingFormStore } from '@/stores/listingFormStore'
import { PIURA_CENTER } from '@/lib/constants'
import { searchAddresses, MIN_SEARCH_LENGTH, type AddressResult } from '@/lib/map/addressSearch'
import { DistrictResolver, NationalDistrictResolver } from '@/lib/map/districtResolver'
import { PeruPlaces } from '@/lib/map/peruPlaces'
import { publishBorder } from '@/lib/map/departamentoBorder'
import { useCapabilitySwitch } from '@/lib/capabilitySwitches'
import { PERU_FENCE_WORDS, PERU_WIDE_SWITCH, placeLine, searchPeruAddresses } from '@/lib/map/peruFence'
import { usePinOutside } from './pinOutside'
import type { PeruDistrict } from '@/lib/map/peruGeography'
import OfficialDistrictPicker from '@/app/features/listings/components/OfficialDistrictPicker'
import type { StepErrors } from './wizardModel'

const CenterPinMap = lazy(() => import('./CenterPinMap'))

/** PE-04: the official district of a pin anywhere in Peru. With none:
 *  `retry` when the outlines could not be read (no signal) or the pin is
 *  outside Piura — the map looks again; a pin in Piura's own area that falls
 *  between its outlines (its coast) gets Piura's list, as before (hostile
 *  review r1 #4, #6). */
/** The most a pin's district may take, every departamento file included
 *  (hostile review r2 #2); then the map looks again. */
export const DISTRICT_LOOKUP_TIMEOUT_MS = 30_000

async function nationalDistrict(lat: number, lng: number): Promise<{ district: PeruDistrict | null; retry: boolean }> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    const late = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('late')), DISTRICT_LOOKUP_TIMEOUT_MS) })
    const hit = await Promise.race([NationalDistrictResolver.shared().districtAt(lat, lng), late])
    if (hit.district || hit.unavailable) return { district: hit.district, retry: hit.unavailable }
    const around = (await PeruPlaces.load()).departmentsAround(lat, lng)
    return { district: null, retry: !(around.length > 0 && around.every((d) => d === 'PE20')) }
  } catch {
    return { district: null, retry: true }
  } finally {
    clearTimeout(timer)
  }
}
const TOKEN = (import.meta.env.VITE_MAPBOX_ACCESS_TOKEN as string | undefined) ?? ''

type Found =
  | { kind: 'idle' }
  | { kind: 'searching' }
  | { kind: 'found'; results: AddressResult[] }
  | { kind: 'none' }
  | { kind: 'failed' }

function ErrorLine({ text }: { text?: string }) {
  if (!text) return null
  return (
    <p data-wizard-error className="mt-2 flex items-start gap-1.5 font-sans text-[14px] leading-[19px] text-error-strong">
      <AlertCircle aria-hidden="true" className="mt-px h-4 w-4 shrink-0 text-error" />
      <span>{text}</span>
    </p>
  )
}

/** `section` (PUB-04b): inside Editar's "Cambiar la ubicación" window — no page title. */
export default function PasoUbicacion({ errors, showErrors, section = false }: { errors: StepErrors; showErrors: boolean; section?: boolean }) {
  const data = useListingFormStore((s) => s.data)
  const updateData = useListingFormStore((s) => s.updateData)
  const pinned = data.latitude != null && data.longitude != null
  const [focus, setFocus] = useState<{ lat: number; lng: number; key: number } | null>(null)
  const [editing, setEditing] = useState(!data.calle)
  const [text, setText] = useState(data.calle)
  const [found, setFound] = useState<Found>({ kind: 'idle' })
  const [chosen, setChosen] = useState<string | null>(data.calle || null)
  const [findingDistrict, setFindingDistrict] = useState(false)
  const [pickerOpen, setPickerOpen] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const shown = (k: string) => (showErrors ? errors[k] : undefined)
  // PE-01 (ADR-096): with the fence down, Peru's border and a search across Peru.
  const peruWide = useCapabilitySwitch(PERU_WIDE_SWITCH)
  const setPinOutside = usePinOutside((s) => s.setOutside)
  useEffect(() => () => setPinOutside(false), [setPinOutside])
  const setNoDistrict = usePinOutside((s) => s.setNoDistrict)

  const applyDistrict = useCallback((d: PeruDistrict | null) => {
    updateData({ distrito: d?.distrito ?? '', provincia: d?.provincia ?? '', departamento: d?.departamento ?? '' })
  }, [updateData])

  // PE-01: the pin is outside Piura's official outlines. Then Piura's list of
  // districts is never offered (hostile review r1 #2).
  const [outsidePiura, setOutsidePiura] = useState(false)
  // A restored draft (pin set, no district) is looked up again, so a pin in
  // Lima never gets Piura's list (hostile review r2 #3).
  const restoredLookup = useRef(false)
  // Only the latest pin's answer counts (hostile review r1 #4).
  const lookup = useRef(0)
  const place = useCallback((lat: number, lng: number) => {
    updateData({ latitude: lat, longitude: lng })
    setFindingDistrict(true)
    const mine = ++lookup.current
    // PE-04: with the switch on, the official outline anywhere in Peru.
    const lookUp = peruWide
      ? nationalDistrict(lat, lng)
      : DistrictResolver.load().then((r) => r.districtForPin(lat, lng)).catch(() => null)
        .then((district) => ({ district, retry: false }))
    lookUp
      .then(({ district: d, retry }) => {
        if (mine !== lookup.current) return
        setOutsidePiura(peruWide && d == null && retry)
        applyDistrict(d)
      })
      .finally(() => { if (mine === lookup.current) setFindingDistrict(false) })
  }, [updateData, applyDistrict, peruWide])
  useEffect(() => {
    if (!peruWide || restoredLookup.current) return
    restoredLookup.current = true
    if (data.latitude != null && data.longitude != null && !data.distrito) place(data.latitude, data.longitude)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [peruWide])

  // D6: with no pin yet, the map opens where the person is (in Piura).
  useEffect(() => {
    if (pinned) return
    const geo = typeof navigator !== 'undefined' ? navigator.geolocation : undefined
    if (!geo) return
    let cancelled = false
    try {
      geo.getCurrentPosition(
        (pos) => {
          const p = { lat: pos.coords.latitude, lng: pos.coords.longitude }
          publishBorder(peruWide)
            .then((b) => b.contains(p.lat, p.lng))
            .catch(() => false)
            .then((inside) => {
              if (!cancelled && inside && useListingFormStore.getState().data.latitude == null) setFocus({ ...p, key: Date.now() })
            })
        },
        () => {},
        { enableHighAccuracy: true, timeout: 10_000, maximumAge: 60_000 },
      )
    } catch {
      // Some browsers throw instead of calling back.
    }
    return () => { cancelled = true }
    // Asked once, when the step opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // The address search: places in Piura, near the pin.
  useEffect(() => {
    const q = text.trim()
    if (!editing || q.length < MIN_SEARCH_LENGTH || q === chosen) {
      setFound({ kind: 'idle' })
      return
    }
    const ctrl = new AbortController()
    const t = setTimeout(() => {
      setFound({ kind: 'searching' })
      const near = pinned ? { lat: data.latitude!, lng: data.longitude! } : PIURA_CENTER
      const search = peruWide
        ? searchPeruAddresses(q, { near })
        : searchAddresses(q, { token: TOKEN || 'missing', near, signal: ctrl.signal })
      search
        .then((results) => { if (!ctrl.signal.aborted) setFound(results.length ? { kind: 'found', results } : { kind: 'none' }) })
        .catch(() => { if (!ctrl.signal.aborted) setFound({ kind: 'failed' }) })
    }, 300)
    return () => { clearTimeout(t); ctrl.abort() }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, chosen, editing, peruWide])

  function choose(r: AddressResult) {
    setChosen(r.name)
    setText(r.name)
    setFound({ kind: 'idle' })
    // The street found is the address; a place (a park, a district) is not.
    updateData({ calle: r.isStreet ? r.name : useListingFormStore.getState().data.calle })
    setFocus({ lat: r.latitude, lng: r.longitude, key: Date.now() })
    place(r.latitude, r.longitude)
    if (r.isStreet) setEditing(false)
  }

  // What the person typed is the address (it may have the number the search
  // does not know), kept with the pin they placed.
  function leaveBox() {
    const t = text.trim()
    if (t && t !== data.calle) updateData({ calle: t })
    if (t && pinned) setEditing(false)
  }

  // D3 (redrawn): distrito, provincia y departamento — «Castilla, Piura, Piura».
  const area = data.distrito ? placeLine(data) : ''
  const readBack = !editing && !!data.calle
  // PE-06 (D22): with the switch on, a placed point with no district (and an
  // answer, not «Buscar de nuevo») — «Falta el distrito», the card, SIGUIENTE off.
  const missesDistrict = peruWide && pinned && !findingDistrict && !data.distrito && !outsidePiura
  useEffect(() => { setNoDistrict(missesDistrict) }, [missesDistrict, setNoDistrict])
  useEffect(() => () => setNoDistrict(false), [setNoDistrict])

  return (
    <div>
      {!section && <h1 className="font-serif text-[28px] font-normal leading-[34px] text-ink lg:text-[34px] lg:leading-10">¿Dónde está?</h1>}

      <div className={`relative ${section ? '' : 'mt-5'}`}>
        {readBack ? (
          <button
            type="button"
            onClick={() => { setText(data.calle); setChosen(data.calle); setEditing(true); setTimeout(() => input.current?.focus(), 0) }}
            aria-label={`Dirección: ${data.calle}${area ? `, ${area}` : ''}. Cambiar`}
            className={`flex min-h-16 w-full cursor-pointer items-center gap-3 rounded-chip bg-white px-4 py-2.5 text-left inset-ring-1 inset-ring-separator hover:inset-ring-ink-tertiary ${FOCUS_RING}`}
          >
            <Search aria-hidden="true" className="h-5 w-5 shrink-0 text-secondary" strokeWidth={2} />
            <span className="flex min-w-0 flex-col">
              <span className="truncate font-sans text-base font-medium text-ink">{data.calle}</span>
              {missesDistrict ? (
                <span className="truncate text-[15px] leading-5 text-error-strong">Falta el distrito</span>
              ) : (
                <span className="truncate text-[15px] leading-5 text-ink-secondary">
                  {findingDistrict ? 'Buscando el distrito…' : area || 'Elige el distrito'}
                </span>
              )}
            </span>
          </button>
        ) : (
          <div className={`flex h-16 items-center gap-3 rounded-chip bg-white px-4 ${shown('calle') ? 'inset-ring-2 inset-ring-error' : `inset-ring-1 inset-ring-separator hover:inset-ring-ink-tertiary ${FIELD_FOCUS}`}`}>
            <Search aria-hidden="true" className="h-5 w-5 shrink-0 text-secondary" strokeWidth={2} />
            <input
              ref={input}
              type="text"
              inputMode="search"
              enterKeyHint="search"
              autoComplete="off"
              aria-label="Dirección: calle y número"
              placeholder={peruWide ? PERU_FENCE_WORDS.searchPeru : 'Busca la calle y el número'}
              value={text}
              onChange={(e) => { setChosen(null); setText(e.target.value) }}
              onBlur={leaveBox}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); leaveBox() } }}
              className="h-full min-w-0 flex-1 bg-transparent font-sans text-base text-ink outline-none placeholder:text-ink-tertiary"
            />
          </div>
        )}
        {found.kind === 'found' && (
          <ul className="absolute left-0 right-0 top-[calc(100%+6px)] z-20 divide-y divide-border overflow-hidden rounded-chip bg-white shadow-float">
            {found.results.map((r) => (
              <li key={r.id}>
                <button
                  type="button"
                  // Before the box's blur, so the choice is not lost.
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => choose(r)}
                  className={`flex min-h-12 w-full cursor-pointer flex-col items-start justify-center px-4 py-2 text-left hover:bg-cream-strong ${FOCUS_RING}`}
                >
                  <span className="text-base text-ink">{r.name}</span>
                  {r.place && <span className="text-[14px] text-ink-secondary">{r.place}</span>}
                </button>
              </li>
            ))}
          </ul>
        )}
        {found.kind === 'searching' && <p className="mt-2 text-[14px] text-ink-tertiary">Buscando…</p>}
        {found.kind === 'none' && <p className="mt-2 text-[14px] text-ink-secondary">No encontramos esa dirección. Mueve el mapa hasta tu propiedad.</p>}
        {found.kind === 'failed' && <p className="mt-2 text-[14px] text-ink-secondary">No pudimos buscar. Mueve el mapa hasta tu propiedad.</p>}
        <ErrorLine text={shown('calle')} />
      </div>

      <div className="mt-3.5">
        <Suspense fallback={<div className="h-[318px] rounded-card bg-surface-muted lg:h-[452px]" />}>
          <CenterPinMap
            latitude={data.latitude}
            longitude={data.longitude}
            focus={focus}
            onChange={place}
            peruWide={peruWide}
            onOutside={setPinOutside}
            className="h-[318px] lg:h-[420px]"
          />
        </Suspense>
        <ErrorLine text={shown('latitude')} />
        {missesDistrict && (
          <div className="mt-3.5 flex items-center gap-2.5 rounded-card bg-white py-3 pr-3 pl-4 shadow-card sm:gap-3 sm:px-5">
            <MapPin aria-hidden="true" className="h-5 w-5 shrink-0 text-secondary" strokeWidth={2} />
            <p className="min-w-0 flex-1 font-sans text-[15px] leading-5 font-medium text-ink sm:text-base">¿En qué distrito está?</p>
            <Button variant="outline" size="sm" className="shrink-0 px-3.5 sm:px-[18px]" onClick={() => setPickerOpen(true)}>Elegir el distrito</Button>
          </div>
        )}
        {!missesDistrict && pinned && !findingDistrict && !data.distrito && (
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="font-sans text-[14px] text-error-strong">No sabemos en qué distrito está ese punto.</span>
            {outsidePiura ? (
              <button type="button" onClick={() => place(data.latitude!, data.longitude!)} className={`min-h-11 cursor-pointer font-sans text-base font-medium text-secondary underline underline-offset-2 ${FOCUS_RING}`}>
                Buscar de nuevo
              </button>
            ) : (
              <button type="button" onClick={() => setPickerOpen(true)} className={`min-h-11 cursor-pointer font-sans text-base font-medium text-secondary underline underline-offset-2 ${FOCUS_RING}`}>
                Elegir el distrito
              </button>
            )}
          </div>
        )}
        {pinned && !!data.distrito && !readBack && (
          <p className="mt-2 text-[15px] leading-5 text-ink-secondary">{findingDistrict ? 'Buscando el distrito…' : area}</p>
        )}
      </div>
      {peruWide && pinned && (
        <DistrictNearDialog
          isOpen={pickerOpen}
          latitude={data.latitude!}
          longitude={data.longitude!}
          onPick={(d) => { applyDistrict(d); setPickerOpen(false) }}
          onClose={() => setPickerOpen(false)}
        />
      )}
      {pickerOpen && !peruWide && (
        <OfficialDistrictPicker onPick={(d) => { applyDistrict(d); setPickerOpen(false) }} onClose={() => setPickerOpen(false)} />
      )}

      <div className="mt-3.5 flex items-center gap-3 rounded-card bg-white px-4 py-3.5 shadow-card sm:px-5">
        <div className="min-w-0 flex-1 cursor-pointer" onClick={() => updateData({ showExactLocation: !data.showExactLocation })}>
          <p className="font-sans text-base font-medium text-ink">Mostrar la dirección exacta</p>
          <p className="text-[15px] leading-5 text-ink-secondary">Si no, mostramos solo la zona.</p>
        </div>
        <Switch hideLabel label="Mostrar la dirección exacta" checked={data.showExactLocation} onChange={(next) => updateData({ showExactLocation: next })} />
      </div>
    </div>
  )
}
