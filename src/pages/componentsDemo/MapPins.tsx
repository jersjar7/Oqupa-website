import { useEffect, useRef, type ReactNode } from 'react'
import { PIN_KINDS, pinKindWord, type PinKind } from '@/lib/map/pinLabel'
import {
  newPinLook, newDotLook, newPinElementFor, newDotElementFor, NEW_GROUP_LOOK, type PinParts,
} from '@/components/explore/mapbox/newPins'
import { RAISED_LEADER_PX } from '@/components/explore/mapbox/pinElements'
import { Board, Cell, Grid, Group } from './layout'

/**
 * /components, map pins (build-plan UI-03c, concept board b-w-pins; decision
 * #6): the same pins as the app — the type drawing and the price; Venta
 * solid green, Alquiler green outline, Destacado gold with its star on a
 * corner badge. Built by the same code the map uses (newPins.ts), live:
 * hover and Tab work for real. On the map they show only while the
 * `newMapPins` switch is on. Staging and local development only.
 */

export const MAP_PINS_SECTION = ['pines', 'Pines del mapa'] as const

const SALE = 'US$ 96 mil'
const RENT = 'S/. 1,200 al mes'

/** Mounts one DOM pin (the map's markers are plain DOM, not React). */
function DomPin({ make }: { make: () => HTMLElement }) {
  const ref = useRef<HTMLDivElement | null>(null)
  useEffect(() => {
    const host = ref.current
    if (!host) return
    const node = make()
    host.append(node)
    return () => node.remove()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return <div ref={ref} className="flex flex-col items-center" />
}

const pin = (p: Partial<PinParts> & { look: PinParts['look'] }) => () =>
  newPinElementFor({ kind: 'casa', text: SALE, aria: `CASA, ${SALE}`, showPoint: true, ...p })

/** A patch of "map": the basemap's pale ground, pins standing on it. */
function MapTile({ state, children, lift = false }: { state: string; children: ReactNode; lift?: boolean }) {
  return (
    <div data-pin-state={state} className={`flex min-h-[64px] items-end justify-center ${lift ? 'pb-0' : 'pb-2'}`}>
      {children}
    </div>
  )
}

function Raised({ make }: { make: () => HTMLElement }) {
  return (
    <div className="flex flex-col items-center">
      <DomPin make={make} />
      <span aria-hidden="true" className="-mt-px block w-[2px] rounded-[1px] bg-ink shadow-[0_0_0_1px_#fff]" style={{ height: RAISED_LEADER_PX }} />
      <span aria-hidden="true" className="block size-[9px] rounded-full border-[1.5px] border-white bg-ink shadow-[0_1px_2px_rgba(0,0,0,0.3)]" />
    </div>
  )
}

const TONES: { id: 'venta' | 'alquiler' | 'destacado'; title: string; look: PinParts['look']; text: string }[] = [
  { id: 'venta', title: 'Venta', look: newPinLook({ isVenta: true }), text: SALE },
  { id: 'alquiler', title: 'Alquiler', look: newPinLook({ isVenta: false }), text: RENT },
  { id: 'destacado', title: 'Destacado', look: newPinLook({ isVenta: true, isBoosted: true }), text: SALE },
]

const word = (k: PinKind) => pinKindWord(k).toLowerCase()

export function MapPinsBoard() {
  const venta = newPinLook({ isVenta: true })
  const dest = newPinLook({ isVenta: true, isBoosted: true })
  const cell = 'min-h-[120px]'
  return (
    <Board
      id={MAP_PINS_SECTION[0]}
      title="Pines del mapa"
      sub="Los mismos pines que la app: el dibujo del tipo y el precio. Venta verde, Alquiler con borde verde, Destacado dorado con su estrella en una esquina."
      rules={[
        'Pasar el mouse sobre un pin o sobre su tarjeta en la lista los resalta a los dos: el pin se oscurece, crece 8% y pasa al frente.',
        'Un clic elige: el pin se vuelve naranja, sube sobre su línea y la tarjeta se abre junto al mapa; el mapa nunca se mueve ni hace zoom (ADR-048).',
        'Tab recorre los pines a la vista; Enter elige. Lejos (zoom menor a 14) cada propiedad es un punto con su dibujo.',
        'Destacado es dorado con texto y dibujo en negro; su estrella va en una insignia negra en la esquina superior izquierda, así el pin no se hace más ancho.',
      ]}
    >
      <Group title="Estados">
        <Grid cols="sm:grid-cols-2 lg:grid-cols-4">
          <Cell label="Normal" cream minH={cell}><MapTile state="normal"><DomPin make={pin({ look: venta })} /></MapTile></Cell>
          <Cell label="Hover" note="Crece 8% y pasa al frente" cream minH={cell}><MapTile state="hover"><DomPin make={pin({ look: venta, demo: 'hover' })} /></MapTile></Cell>
          <Cell label="Su tarjeta con hover" note="Igual que el hover" cream minH={cell}><MapTile state="tarjeta"><DomPin make={pin({ look: venta, demo: 'hover' })} /></MapTile></Cell>
          <Cell label="Foco del teclado" cream minH={cell}><MapTile state="foco"><DomPin make={pin({ look: venta, demo: 'focus' })} /></MapTile></Cell>
          <Cell label="Elegido" note="Sube sobre su línea; se abre la tarjeta" cream minH={cell}>
            <MapTile state="elegido" lift><Raised make={pin({ look: newPinLook({ isVenta: true, isSelected: true }), showPoint: false })} /></MapTile>
          </Cell>
          <Cell label="Alquiler" cream minH={cell}><MapTile state="alquiler"><DomPin make={pin({ look: newPinLook({ isVenta: false }), text: RENT, aria: `CASA, ${RENT}` })} /></MapTile></Cell>
          <Cell label="Destacado" cream minH={cell}><MapTile state="destacado"><DomPin make={pin({ look: dest, aria: `Destacado: CASA, ${SALE}` })} /></MapTile></Cell>
          <Cell label="Destacado elegido" note="La estrella sigue en la esquina" cream minH={cell}>
            <MapTile state="destacado-elegido" lift><Raised make={pin({ look: newPinLook({ isVenta: true, isBoosted: true, isSelected: true }), showPoint: false })} /></MapTile>
          </Cell>
          <Cell label="Ubicación aproximada" note="Sin punta: flota sobre el círculo" cream minH={cell}><MapTile state="aproximada"><DomPin make={pin({ look: venta, showPoint: false })} /></MapTile></Cell>
          <Cell label="Lejos · puntos" note="Con zoom menor a 14" cream minH={cell}>
            <MapTile state="puntos">
              <div className="flex items-center gap-3">
                <DomPin make={() => newDotElementFor('casa', newDotLook({ isVenta: true }), 'Venta')} />
                <DomPin make={() => newDotElementFor('departamento', newDotLook({ isVenta: false }), 'Alquiler')} />
                <DomPin make={() => newDotElementFor('casa', newDotLook({ isVenta: true, isBoosted: true }), 'Destacado')} />
              </div>
            </MapTile>
          </Cell>
          <Cell label="Misma dirección" note="Abre solo esas 3" cream minH={cell}>
            <MapTile state="misma-direccion"><DomPin make={pin({ kind: null, text: '3 aquí', aria: '3 propiedades aquí', look: NEW_GROUP_LOOK })} /></MapTile>
          </Cell>
        </Grid>
      </Group>
      {TONES.map((t) => (
        <Group key={t.id} title={`Cada tipo · ${t.title}`}>
          <div data-testid={`tipos-${t.id}`} className="flex flex-wrap gap-x-4 gap-y-5 rounded-[18px] bg-cream p-4 pt-6 inset-ring-1 inset-ring-border">
            {PIN_KINDS.map((k) => (
              <div key={k} data-pin-kind={k} className="flex flex-col items-center gap-1.5">
                <DomPin make={pin({ kind: k, look: t.look, text: t.text, aria: `${pinKindWord(k)}, ${t.text}` })} />
                <span className="text-[15px] leading-5 text-ink-secondary">{word(k)}</span>
              </div>
            ))}
          </div>
        </Group>
      ))}
    </Board>
  )
}
