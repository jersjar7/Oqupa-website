// UI-03c (build plan; decision #6 / LST-00): the website's new map pins, the
// same as the app's (UI-02c, map_pin_look.dart) and the concept board
// b-w-pins (web/b1.js, lib/ui.css `.pin`):
//
//  - Venta: solid green, white price and drawing.
//  - Alquiler: white with a 2 px green outline inside, green price and drawing.
//  - Destacado: gold, ink price and drawing; its star sits on a small ink
//    badge on the top-left corner, so the drawing keeps its place and the pin
//    is no wider. No photo.
//  - Selected: orange with ink words, 36 px, raised on an ink line (ADR-048).
//  - Hover (or its card hovered in the list): darker, 8% larger, in front.
//    Keyboard focus: a green ring.
//  - Every pin starts with its type's small drawing, then the price.
//
// Shown only while the server's `newMapPins` switch is on (ExploreMap reads
// it); off, the map draws today's style-A pins from pinElements.ts. Plain DOM
// (Mapbox owns the marker elements); every marker is a real <button>.
import { pinLabelFor, type PinKind } from '@/lib/map/pinLabel'
import type { ListingWithProperty } from '@/types/explore'
import { isBoostLive } from '@/lib/boostState'
import { currentPointerKind, pointerWords, type PointerKind } from '@/lib/pointerWords'
import {
  createPinElement, createBoostedPinElement, createDotElement, createGroupElement, createRaisedPinElement,
  dotPx, RAISED_LEADER_PX, RAISED_ANCHOR_PX,
} from './pinElements'

/** Brand tokens only (src/index.css). */
export const NEW_PIN_COLORS = {
  green: 'var(--color-secondary)',
  greenDark: 'var(--color-green-d)',
  greenPale: 'var(--color-green-soft2)',
  greenSoft: 'var(--color-green-soft)',
  gold: 'var(--color-boost)',
  goldDark: 'var(--color-boost-hover)',
  orange: 'var(--color-primary)',
  orangeDark: 'var(--color-primary-hover)',
  ink: 'var(--color-ink)',
  white: '#FFFFFF',
} as const

export const NEW_PIN_HEIGHT = 30
export const NEW_PIN_SELECTED_HEIGHT = 36
const HOVER_SCALE = 1.08
const FONT = "var(--font-sans, 'Gotham', system-ui, sans-serif)"
const SHADOW = '0 2px 6px rgba(0,0,0,0.18)'
const SHADOW_SELECTED = '0 6px 16px rgba(0,0,0,0.25)'
const FOCUS_RING = `0 0 0 3px #FFFFFF, 0 0 0 5px ${NEW_PIN_COLORS.green}`

export type NewPinTone = 'venta' | 'alquiler' | 'destacado' | 'selected' | 'group'

export interface NewPinLook {
  tone: NewPinTone
  body: string
  ink: string
  outline: string | null
  star: boolean
  /** The body on hover / while its card is hovered. */
  hover: string
}

export function newPinLook(o: { isVenta: boolean; isBoosted?: boolean; isSelected?: boolean }): NewPinLook {
  const C = NEW_PIN_COLORS
  if (o.isSelected) return { tone: 'selected', body: C.orange, ink: C.ink, outline: null, star: !!o.isBoosted, hover: C.orangeDark }
  if (o.isBoosted) return { tone: 'destacado', body: C.gold, ink: C.ink, outline: null, star: true, hover: C.goldDark }
  if (o.isVenta) return { tone: 'venta', body: C.green, ink: C.white, outline: null, star: false, hover: C.greenDark }
  return { tone: 'alquiler', body: C.white, ink: C.green, outline: C.green, star: false, hover: C.greenSoft }
}

const GROUP_LOOK: NewPinLook = {
  tone: 'group', body: NEW_PIN_COLORS.ink, ink: NEW_PIN_COLORS.white, outline: null, star: false, hover: NEW_PIN_COLORS.ink,
}

export interface NewDotLook { body: string; edge: string; ink: string; wideEdge: boolean }

export function newDotLook(o: { isVenta: boolean; isBoosted?: boolean }): NewDotLook {
  const C = NEW_PIN_COLORS
  if (o.isBoosted) return { body: C.gold, edge: C.white, ink: C.ink, wideEdge: false }
  if (o.isVenta) return { body: C.green, edge: C.white, ink: C.white, wideEdge: false }
  return { body: C.white, edge: C.green, ink: C.green, wideEdge: true }
}

/**
 * The type drawings — the same shapes as the app's MapMarkerPainter and the
 * concept's TY(): `ink` is the drawing; doors and windows are cut in the
 * pin's colour (`currentColor`, so a hover recolours them with the pin).
 */
export function typeDrawingSvg(kind: PinKind, size: number, ink: string, cut: string): string {
  const R = (x1: number, y1: number, x2: number, y2: number, f: string) =>
    `<rect x="${x1}" y="${y1}" width="${x2 - x1}" height="${y2 - y1}" style="fill:${f}"/>`
  const I = ink
  const K = 'currentColor'
  let d = ''
  if (kind === 'casa') d = `<path d="M5 50L50 5L95 50V100H5Z" style="fill:${I}"/>` + R(40, 65, 60, 100, K)
  else if (kind === 'departamento') {
    d = R(20, 0, 80, 100, I)
    for (const r of [15, 40]) for (const c of [33, 56]) d += R(c, r, c + 11, r + 12, K)
    d += R(44, 70, 56, 100, K)
  } else if (kind === 'terreno') {
    const E = [[8, 60, 92, 60], [92, 60, 92, 95], [92, 95, 8, 95], [8, 95, 8, 60]] as const
    for (const [ax, ay, bx, by] of E) {
      for (let i = 0; i < 6; i += 2) {
        d += `<line x1="${ax + (bx - ax) * i / 6}" y1="${ay + (by - ay) * i / 6}" x2="${ax + (bx - ax) * (i + 1) / 6}" y2="${ay + (by - ay) * (i + 1) / 6}" style="stroke:${I}" stroke-width="11"/>`
      }
    }
    d += R(26, 5, 33, 60, I) + `<path d="M33 5L68 18L33 32Z" style="fill:${I}"/>`
  } else if (kind === 'local') d = `<path d="M2 12H98L88 42H12Z" style="fill:${I}"/>` + R(15, 47, 85, 100, I) + R(27, 62, 47, 100, K)
  else if (kind === 'oficina') {
    d = R(10, 5, 90, 100, I)
    for (const c of [22, 44, 66]) d += R(c, 20, c + 13, 36, K)
    d += R(22, 48, 79, 58, K) + R(42, 72, 58, 100, K)
  } else if (kind === 'alojamiento') {
    d = `<rect x="5" y="50" width="90" height="32" rx="6" style="fill:${I}"/><rect x="5" y="25" width="31" height="27" rx="6" style="fill:${I}"/>`
      + R(5, 82, 15, 100, I) + R(85, 82, 95, 100, I)
  } else d = `<rect x="25" y="0" width="50" height="100" rx="6" style="fill:${I}"/><circle cx="64" cy="55" r="6" style="fill:${K}"/>`
  return `<svg data-role="drawing" width="${size}" height="${size}" viewBox="0 0 100 100" aria-hidden="true" style="flex:none;overflow:visible;color:${cut}">${d}</svg>`
}

function starSvg(size: number): string {
  const pts: string[] = []
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? 50 : 22.5
    const a = -Math.PI / 2 + (i * Math.PI) / 5
    pts.push(`${(50 + r * Math.cos(a)).toFixed(1)},${(52 + r * Math.sin(a)).toFixed(1)}`)
  }
  return `<svg width="${size}" height="${size}" viewBox="0 0 100 100" aria-hidden="true"><polygon points="${pts.join(' ')}" style="fill:${NEW_PIN_COLORS.gold}"/></svg>`
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, css: Partial<CSSStyleDeclaration> = {}): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag)
  Object.assign(e.style, css)
  return e
}

export type PinDemo = 'hover' | 'focus'

export interface PinParts {
  kind: PinKind | null
  text: string
  aria: string
  look: NewPinLook
  showPoint: boolean
  demo?: PinDemo
}

/** The pill (and its point): shared by listing pins and the same-address pin. */
function buildPin(p: PinParts): { root: HTMLDivElement; button: HTMLButtonElement } {
  const { look } = p
  const sel = look.tone === 'selected'
  const root = el('div', { display: 'flex', flexDirection: 'column', alignItems: 'center', cursor: 'pointer' })
  const button = el('button', {
    position: 'relative', display: 'flex', alignItems: 'center', gap: sel ? '6px' : '5px',
    height: `${sel ? NEW_PIN_SELECTED_HEIGHT : NEW_PIN_HEIGHT}px`,
    padding: p.kind ? (sel ? '0 13px 0 11px' : '0 10px 0 8px') : '0 10px',
    borderRadius: '999px', border: 'none', fontFamily: FONT, fontWeight: '700',
    fontSize: `${sel ? 15 : 14}px`, lineHeight: '1', whiteSpace: 'nowrap', cursor: 'pointer',
    transformOrigin: 'bottom center', transition: 'transform 120ms ease-out', outline: 'none',
  })
  button.type = 'button'
  button.dataset.role = 'pill'
  button.setAttribute('aria-label', p.aria)
  button.style.color = look.ink
  const baseShadow = (look.outline ? `inset 0 0 0 2px ${look.outline}, ` : '') + (sel ? SHADOW_SELECTED : SHADOW)
  button.style.boxShadow = baseShadow
  if (p.kind) button.insertAdjacentHTML('beforeend', typeDrawingSvg(p.kind, sel ? 17 : 15, look.ink, look.body))
  const words = el('span')
  words.textContent = p.text
  button.append(words)
  if (look.star) {
    const badge = sel ? 20 : 18
    const star = el('span', {
      position: 'absolute', left: `${sel ? -8 : -7}px`, top: `${sel ? -8 : -7}px`, width: `${badge}px`, height: `${badge}px`,
      borderRadius: '50%', border: '2px solid #FFFFFF', boxSizing: 'border-box', display: 'flex',
      alignItems: 'center', justifyContent: 'center', lineHeight: '0',
    })
    star.style.backgroundColor = NEW_PIN_COLORS.ink
    star.dataset.role = 'star'
    star.innerHTML = starSvg(sel ? 11 : 10)
    button.append(star)
  }
  root.append(button)

  let point: SVGPathElement | null = null
  if (p.showPoint) {
    const wrap = el('div', { marginTop: '-2px', lineHeight: '0', filter: 'drop-shadow(0 1px 1px rgba(0,0,0,0.12))' })
    wrap.dataset.role = 'point'
    wrap.innerHTML = `<svg width="12" height="8" viewBox="0 0 12 8" aria-hidden="true" style="overflow:visible"><path d="M0 0 L6 6 L12 0" stroke-width="2"/></svg>`
    point = wrap.querySelector('path')
    root.append(wrap)
  }

  const paint = (bg: string) => {
    button.style.backgroundColor = bg
    const drawing = button.querySelector<SVGElement>('[data-role="drawing"]')
    if (drawing) drawing.style.color = bg
    if (point) {
      point.style.fill = bg
      point.style.stroke = look.outline ?? 'none'
    }
  }
  let layer: string | null = null
  const enter = () => {
    paint(look.hover)
    button.style.transform = `scale(${HOVER_SCALE})`
    layer = root.style.zIndex
    root.style.zIndex = '5'
  }
  const leave = () => {
    paint(look.body)
    button.style.transform = ''
    if (layer !== null) root.style.zIndex = layer
    layer = null
  }
  paint(look.body)
  button.addEventListener('mouseenter', enter)
  button.addEventListener('mouseleave', leave)
  button.addEventListener('focus', () => {
    let keyboard = true
    try { keyboard = button.matches(':focus-visible') } catch { /* older engines */ }
    if (keyboard) button.style.boxShadow = `${FOCUS_RING}, ${baseShadow}`
  })
  button.addEventListener('blur', () => { button.style.boxShadow = baseShadow })
  if (p.demo === 'hover') {
    paint(look.hover)
    button.style.transform = `scale(${HOVER_SCALE})`
  } else if (p.demo === 'focus') {
    button.style.boxShadow = `${FOCUS_RING}, ${baseShadow}`
  }
  return { root, button }
}

/** A pin from its parts, for the /components page (no listing needed). */
export function newPinElementFor(p: PinParts): HTMLDivElement {
  return buildPin(p).root
}

/** A far-out dot from its parts, for the /components page. */
export function newDotElementFor(kind: PinKind, look: NewDotLook, label: string): HTMLDivElement {
  const root = el('div', { display: 'flex' })
  const size = dotPx()
  const k = size / 19
  const dot = el('button', {
    width: `${size}px`, height: `${size}px`, borderRadius: '50%', padding: '0', boxSizing: 'border-box',
    boxShadow: '0 1px 3px rgba(0,0,0,0.3)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer',
  })
  dot.style.border = `${(look.wideEdge ? 2.5 : 1.5) * k}px solid ${look.edge}`
  dot.style.backgroundColor = look.body
  dot.type = 'button'
  dot.setAttribute('aria-label', label)
  dot.innerHTML = typeDrawingSvg(kind, Math.round(11 * k), look.ink, look.body)
  root.append(dot)
  return root
}

export const NEW_GROUP_LOOK = GROUP_LOOK

/** A listing's new pin: drawing + price. A Destacado is the gold pin. */
export function createNewPinElement(
  item: ListingWithProperty,
  state: { selected: boolean; demo?: PinDemo; showPoint?: boolean },
): HTMLDivElement {
  const label = pinLabelFor(item)
  const boosted = isBoostLive(item.listing)
  const look = newPinLook({ isVenta: item.property.operationType !== 'alquiler', isBoosted: boosted, isSelected: state.selected })
  const { root } = buildPin({
    kind: label.kind,
    text: label.priceLine,
    aria: `${boosted ? 'Destacado: ' : ''}${label.typeLine}, ${label.priceLine}`,
    look,
    showPoint: state.showPoint ?? item.listing.showExactLocation !== false,
    demo: state.demo,
  })
  root.dataset.kind = label.kind
  root.dataset.listingId = item.listing.id
  root.dataset.selected = state.selected ? '1' : ''
  if (boosted) root.dataset.boosted = '1'
  return root
}

/** Far out: one dot per listing, in the new colours, its drawing inside. */
export function createNewDotElement(item: ListingWithProperty, onTap: () => void): HTMLDivElement {
  const label = pinLabelFor(item)
  const look = newDotLook({ isVenta: item.property.operationType !== 'alquiler', isBoosted: isBoostLive(item.listing) })
  const root = newDotElementFor(label.kind, look, `${label.typeLine}, ${label.priceLine}`)
  root.dataset.listingId = item.listing.id
  root.querySelector('button')!.addEventListener('click', (e) => {
    e.stopPropagation()
    onTap()
  })
  return root
}

/** Listings at the very same address: "3 aquí", white on ink. A click lists them. */
export function createNewGroupElement(count: number, onTap: () => void, device: PointerKind = currentPointerKind()): HTMLDivElement {
  const { root, button } = buildPin({
    kind: null, text: `${count} aquí`, aria: pointerWords(device).groupAria(count), look: GROUP_LOOK, showPoint: true,
  })
  button.addEventListener('click', (e) => {
    e.stopPropagation()
    onTap()
  })
  return root
}

/** The selected (or tapped-dot) pin raised on an ink line ending half a dot
 *  above the spot (ADR-033/048); a click opens the listing. */
export function createNewRaisedPinElement(
  item: ListingWithProperty,
  onOpen: () => void,
  state: { selected: boolean } = { selected: false },
): HTMLDivElement {
  const pin = createNewPinElement(item, { selected: state.selected, showPoint: !state.selected })
  pin.querySelector('button')!.addEventListener('click', (e) => {
    e.stopPropagation()
    onOpen()
  })
  const root = el('div', { display: 'flex', flexDirection: 'column', alignItems: 'center', cursor: 'pointer' })
  root.dataset.listingId = item.listing.id
  root.dataset.raised = '1'
  const leader = el('div', {
    width: '2px', height: '0px', marginTop: '-1px', boxShadow: '0 0 0 1px #FFFFFF', borderRadius: '1px',
    transition: 'height 200ms ease-out',
  })
  leader.style.backgroundColor = NEW_PIN_COLORS.ink
  leader.dataset.role = 'leader'
  const gap = el('div', { height: `${RAISED_ANCHOR_PX / 2}px`, width: '1px' })
  gap.dataset.role = 'dot-gap'
  root.append(pin, leader, gap)
  requestAnimationFrame(() => requestAnimationFrame(() => {
    leader.style.height = `${RAISED_LEADER_PX}px`
  }))
  return root
}

/** Which builders the map uses: today's (off) or the new pins (on). */
export function markerFactories(newPins: boolean) {
  return newPins
    ? {
      pin: createNewPinElement,
      boosted: createNewPinElement,
      dot: createNewDotElement,
      group: (count: number, _isVenta: boolean, onTap: () => void) => createNewGroupElement(count, onTap),
      raised: createNewRaisedPinElement,
    }
    : {
      pin: createPinElement,
      boosted: createBoostedPinElement,
      dot: createDotElement,
      group: (count: number, isVenta: boolean, onTap: () => void) => createGroupElement(count, isVenta, onTap),
      raised: createRaisedPinElement,
    }
}
