// NEG-11 (board w-districts) — the map beside the district list: the official
// outlines (IGN Perú, the file the site already serves) on Mapbox, as
// Analítica's map (DistrictMap.tsx). The chosen districts are filled green; a
// click on a district adds or removes it; the hover card names it and says
// what a click does. Shown from 768 px up; on a phone the list does the job.
//
// PE-06 (`peruWide`, F4/F92–F94): with `names` and `province`, the map shows
// the provincia's departamento — Piura's bundled file, any other one's PE-02
// file from oqupa.com — framed on the provincia (or on what is chosen in it).
import { useEffect, useRef, useState } from 'react'
import mapboxgl from 'mapbox-gl'
import 'mapbox-gl/dist/mapbox-gl.css'
import { DISTRICT_OUTLINES_URL, fetchDepartmentFile } from '@/lib/map/districtResolver'
import type { NationalDistrictChoice } from '@/lib/map/nationalDistricts'
import { boxesByCode, focusBox, type LngLatBox } from '@/app/features/analytics/mapView'
import { token as colour } from '@/app/features/analytics/tokens'
import { districtLabel } from '../lib/officialDistricts'

const MAPBOX_STYLE = 'mapbox://styles/mapbox/standard'
const SOURCE = 'picker-districts'
const FILL = `${SOURCE}-fill`
const LINE = `${SOURCE}-line`
// Piura's city — Piura, Castilla and Veintiséis de Octubre — where most
// inmobiliarias work: the first view when nothing is chosen yet.
const CITY_BOX: LngLatBox = [[-80.78, -5.27], [-80.55, -5.09]]
export const MAP_FAILED = 'No pudimos cargar el mapa. Elige en la lista.'

let outlines: Promise<{ features?: unknown[] }> | null = null
const loadOutlines = () => (outlines ??= fetch(DISTRICT_OUTLINES_URL).then((r) => {
  if (!r.ok) throw new Error(String(r.status))
  return r.json() as Promise<{ features?: unknown[] }>
}).catch((e: unknown) => { outlines = null; throw e }))
/** Tests only: forget the loaded outlines. */
export const _forgetOutlinesForTests = () => { outlines = null }

const fillFor = (selected: readonly string[]) => [
  'case',
  ['in', ['get', 'ubigeo'], ['literal', [...selected]]],
  colour('map-3'),
  colour('map-empty'),
]
const opacityFor = (selected: readonly string[]) => [
  'case', ['in', ['get', 'ubigeo'], ['literal', [...selected]]], 0.62, 0.18,
]

const departmentFiles = new Map<string, Promise<{ features?: unknown[] }>>()
/** A departamento's outlines: Piura's bundled file, any other from /boundaries/peru/. */
function loadDepartment(dep: string, names: NationalDistrictChoice): Promise<{ features?: unknown[] }> {
  if (dep === 'PE20') return loadOutlines()
  const held = departmentFiles.get(dep)
  if (held) return held
  const file = names.places.fileOf(dep)
  const p = (file ? fetchDepartmentFile(file) : Promise.resolve(null)).then((text) => {
    if (!text) throw new Error('no file')
    const geo = JSON.parse(text) as { features?: { properties?: { ubigeo?: unknown } }[] }
    // Only that departamento's districts are ever drawn (as PE-04 reads them).
    if (!Array.isArray(geo.features) || !geo.features.every((f) => typeof f.properties?.ubigeo === 'string' && f.properties.ubigeo.startsWith(dep))) {
      throw new Error('not this departamento')
    }
    return geo
  }).catch((e: unknown) => { departmentFiles.delete(dep); throw e })
  departmentFiles.set(dep, p)
  return p
}

interface DistrictPickerMapProps {
  token: string
  selected: readonly string[]
  onToggle: (code: string) => void
  className?: string
  /** PE-06: the national names and the provincia shown (null: Piura's city as before). */
  names?: NationalDistrictChoice | null
  province?: string | null
}

export default function DistrictPickerMap({ token, selected, onToggle, className = '', names = null, province = null }: DistrictPickerMapProps) {
  const box = useRef<HTMLDivElement>(null)
  const mapRef = useRef<mapboxgl.Map | null>(null)
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(!token)
  const latest = useRef({ selected, onToggle, names, province })
  latest.current = { selected, onToggle, names, province }
  const label = (code: string) => (latest.current.names ? latest.current.names.shortName(code) : districtLabel(code))
  const shownDep = useRef<string | null>('PE20')

  useEffect(() => {
    if (!box.current || !token) return
    let map: mapboxgl.Map
    try {
      mapboxgl.accessToken = token
      map = new mapboxgl.Map({
        container: box.current,
        style: MAPBOX_STYLE,
        bounds: CITY_BOX,
        fitBoundsOptions: { padding: 16 },
        attributionControl: true,
        language: 'es',
      })
    } catch {
      setFailed(true)
      return
    }
    mapRef.current = map
    map.addControl(new mapboxgl.NavigationControl({ showCompass: false }), 'top-right')
    map.scrollZoom?.disable()
    const refit = new ResizeObserver(() => map.resize())
    refit.observe(box.current)
    // As on Explorar: no business, transit or landmark names (ADR-033).
    map.on('style.load', () => {
      // Road numbers too (UI review r1: the route shields read as noise here).
      for (const key of ['showPointOfInterestLabels', 'showTransitLabels', 'showLandmarkIcons', 'showLandmarkIconLabels', 'showRoadLabels']) {
        try { map.setConfigProperty('basemap', key, false) } catch { /* a key this style version lacks */ }
      }
    })
    let gone = false
    map.on('load', () => {
      loadOutlines().then((geo) => {
        if (gone) return
        map.addSource(SOURCE, { type: 'geojson', data: geo as GeoJSON.FeatureCollection })
        map.addLayer({ id: FILL, type: 'fill', source: SOURCE, paint: { 'fill-color': colour('map-empty'), 'fill-opacity': 0.18 } })
        map.addLayer({ id: LINE, type: 'line', source: SOURCE, paint: { 'line-color': colour('secondary'), 'line-width': 1.2 } })
        // PE-06 (F4): the districts named on the map (UI review r1 #3).
        if (latest.current.names) {
          map.addLayer({
            id: `${SOURCE}-names`, type: 'symbol', source: SOURCE,
            layout: { 'text-field': ['get', 'distrito'], 'text-size': 12, 'text-max-width': 8, 'text-padding': 4 },
            paint: { 'text-color': colour('ink'), 'text-halo-color': colour('cream'), 'text-halo-width': 1.4 },
          })
        }
        // The first view: what is already chosen, else Piura's city.
        const chosen = latest.current.selected
        if (chosen.length > 0) {
          const target = focusBox(boxesByCode(geo as Parameters<typeof boxesByCode>[0]), [...chosen])
          map.fitBounds(target, { padding: 40, maxZoom: 11.5, duration: 0 })
        }
        drawn = true
        setFailed(false)
        setReady(true)
      }).catch(() => { if (!gone) setFailed(true) })
    })
    // A refused token or style: say so, unless the outlines already drew (the
    // districts still take clicks without the streets under them).
    let drawn = false
    map.on('error', (e) => {
      const status = (e?.error as { status?: number } | undefined)?.status
      if ((status === 401 || status === 403) && !drawn) setFailed(true)
    })

    const codeOf = (e: mapboxgl.MapLayerMouseEvent) => {
      const u = e.features?.[0]?.properties?.ubigeo
      return typeof u === 'string' && label(u) ? u : null
    }
    map.on('click', FILL, (e: mapboxgl.MapLayerMouseEvent) => {
      const code = codeOf(e)
      if (code) latest.current.onToggle(code)
    })
    const popup = new mapboxgl.Popup({ closeButton: false, closeOnClick: false, offset: 12, className: 'analitica-popup' })
    map.on('mousemove', FILL, (e: mapboxgl.MapLayerMouseEvent) => {
      const code = codeOf(e)
      if (!code) { popup.remove(); return }
      const el = document.createElement('div')
      const t = document.createElement('p')
      t.className = 'font-sans text-sm font-medium text-ink'
      t.textContent = label(code)
      const l = document.createElement('p')
      l.className = 'text-[13px] text-ink-secondary'
      l.textContent = latest.current.selected.includes(code) ? 'Clic para quitar' : 'Clic para agregar'
      el.append(t, l)
      map.getCanvas().style.cursor = 'pointer'
      popup.setLngLat(e.lngLat).setDOMContent(el).addTo(map)
    })
    map.on('mouseleave', FILL, () => {
      map.getCanvas().style.cursor = ''
      popup.remove()
    })
    return () => {
      gone = true
      refit.disconnect()
      popup.remove()
      map.remove()
      mapRef.current = null
    }
  }, [token])

  // PE-06: the provincia's departamento, framed on the provincia.
  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready || !names || !province) return
    const dep = province.slice(0, 4)
    let live = true
    loadDepartment(dep, names).then((geo) => {
      if (!live || !mapRef.current) return
      const src = map.getSource(SOURCE) as mapboxgl.GeoJSONSource | undefined
      if (shownDep.current !== dep) {
        src?.setData(geo as GeoJSON.FeatureCollection)
        shownDep.current = dep
      }
      const boxes = boxesByCode(geo as Parameters<typeof boxesByCode>[0])
      const inProv = latest.current.selected.filter((c) => c.startsWith(province))
      map.fitBounds(focusBox(boxes, inProv.length > 0 ? inProv : [province]), { padding: 40, maxZoom: 11.5, duration: 0 })
      setFailed(false)
    }).catch(() => { if (live) setFailed(true) })
    return () => { live = false }
  }, [ready, names, province])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return
    map.setPaintProperty(FILL, 'fill-color', fillFor(selected) as mapboxgl.ExpressionSpecification)
    map.setPaintProperty(FILL, 'fill-opacity', opacityFor(selected) as mapboxgl.ExpressionSpecification)
  }, [ready, selected])

  return (
    <div className={`relative overflow-hidden rounded-[16px] bg-surface-muted ${className}`}>
      <div ref={box} className="h-full w-full" role="img" aria-label={names && province ? `Mapa de distritos de ${names.provinceName(province)}` : 'Mapa de distritos de Piura'} />
      {failed && (
        <p className="absolute inset-0 flex items-center justify-center px-6 text-center text-[15px] text-ink-secondary">
          {MAP_FAILED}
        </p>
      )}
    </div>
  )
}
