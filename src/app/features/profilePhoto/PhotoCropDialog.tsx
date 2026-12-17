// PRO-12 — «Tu foto»: the circle crop. On a computer (w-photo-crop) a window
// over the page: drag to move, the bar to zoom (a mouse cannot pinch). On a
// phone (m-w-photo-crop-ios) the whole screen, dark: move and zoom with two
// fingers, «Usar esta foto» and «Elegir otra» at the bottom, «Cancelar» on top.
//
// PRO-14 (F56–F58): the same window crops an inmobiliaria's logo (a square
// with rounded corners) and its cover (a 3:1 band, as wide as on the page),
// with their own words; a photo the caller refuses (a cover under 1200 px)
// shows the caller's warning and offers only ELEGIR OTRA or Cancelar.
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode, type WheelEvent } from 'react'
import { X, Image as ImageIcon } from 'lucide-react'
import Button from '@/app/components/ui/Button'
import { useMediaQuery } from '@/hooks/useMediaQuery'
import { baseScale, clampOffset, clampZoom, cropFrameRect, MAX_ZOOM, zoomAround, type Point, type Size } from './cropMath'
import { PHOTO_WORDS as W } from './profilePhotoWords'

export interface PhotoCropDialogProps {
  /** The opened photo; null closes the window. */
  photo: { url: string; img: HTMLImageElement; size: Size } | null
  /** The kept part, in the photo's own pixels (`size` = `sw`, for the square shapes). */
  onUse: (rect: CropRect) => void | Promise<void>
  onOther: () => void
  onClose: () => void
  /** PRO-14: what is kept — the profile photo's circle (default), a logo's rounded square, a cover's 3:1 band. */
  shape?: CropShape
  /** PRO-14: the window's title, hint (a computer's) and main button, for the logo and the cover. */
  words?: { title: string; hint: string; use: string }
  /** PRO-14: shown under the picture (the cover too small, F58). */
  warning?: ReactNode
  /** PRO-14: this photo cannot be used — the main button becomes ELEGIR OTRA, the other Cancelar. */
  refuse?: boolean
  /** The most it may zoom (a cover keeps enough of the photo to stay sharp); MAX_ZOOM by default. */
  maxZoom?: number
}

export type CropShape = 'circle' | 'logo' | 'cover'
export interface CropRect { sx: number; sy: number; size: number; sw: number; sh: number }

/** The cover's band on the page is three times as wide as tall. */
export const COVER_RATIO = 3

const DESK = { w: 560, h: 340, circle: 260 }

export default function PhotoCropDialog({ photo, onUse, onOther, onClose, shape = 'circle', words, warning, refuse = false, maxZoom = MAX_ZOOM }: PhotoCropDialogProps) {
  const phone = useMediaQuery('(max-width: 639px)')
  const ref = useRef<HTMLDialogElement>(null)
  const open = photo !== null

  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) {
      // jsdom has no showModal.
      if (typeof d.showModal === 'function') d.showModal()
      else d.setAttribute('open', '')
      // Focus starts on the title «Tu foto», not on Cancelar (no ring on open).
      d.querySelector<HTMLElement>('h2')?.focus()
    } else if (!open && d.open) {
      if (typeof d.close === 'function') d.close()
      else d.removeAttribute('open')
    }
  }, [open])

  useEffect(() => {
    const d = ref.current
    if (!d) return
    const cancel = (e: Event) => { e.preventDefault(); onClose() }
    d.addEventListener('cancel', cancel)
    return () => d.removeEventListener('cancel', cancel)
  }, [onClose])

  const cls = phone
    ? 'm-0 h-[100dvh] max-h-none w-screen max-w-none border-none bg-[#111] p-0 backdrop:bg-black'
    : 'm-auto w-[calc(100%-2rem)] max-w-[620px] rounded-2xl border-none bg-transparent p-0 backdrop:bg-black/50 backdrop:backdrop-blur-sm'

  return (
    <dialog ref={ref} className={cls} aria-label={words?.title ?? W.cropTitle} data-photo-crop={phone ? 'phone' : 'computer'}>
      {photo && <CropBody key={photo.url} photo={photo} phone={phone} onUse={onUse} onOther={onOther} onClose={onClose} shape={shape} words={words} warning={warning} refuse={refuse} maxZoom={Math.max(1, Math.min(MAX_ZOOM, maxZoom))} />}
    </dialog>
  )
}

function CropBody({ photo, phone, onUse, onOther, onClose, shape, words, warning, refuse, maxZoom }: Required<Pick<PhotoCropDialogProps, 'onUse' | 'onOther' | 'onClose'>> & Pick<PhotoCropDialogProps, 'words' | 'warning'> & { photo: NonNullable<PhotoCropDialogProps['photo']>; phone: boolean; shape: CropShape; refuse: boolean; maxZoom: number }) {
  const capZoom = (z: number) => Math.min(maxZoom, clampZoom(z))
  const title = words?.title ?? W.cropTitle
  const hint = words?.hint ?? W.cropHintComputer
  const useLabel = words?.use ?? W.use
  const areaRef = useRef<HTMLDivElement>(null)
  const [box, setBox] = useState<{ w: number; h: number }>(phone ? { w: 390, h: 420 } : { w: DESK.w, h: DESK.h })
  const [zoom, setZoom] = useState(1)
  const [offset, setOffset] = useState<Point>({ x: 0, y: 0 })
  const [busy, setBusy] = useState(false)
  const pointers = useRef(new Map<number, Point>())
  const pinch = useRef<{ dist: number; zoom: number } | null>(null)

  // The box follows the screen: the circle is 260 on a computer, the width less 60 (at most 330) on a phone.
  useEffect(() => {
    const el = areaRef.current
    if (!el) return
    const measure = () => {
      const r = el.getBoundingClientRect()
      if (r.width > 0 && r.height > 0) setBox({ w: r.width, h: r.height })
    }
    measure()
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null
    ro?.observe(el)
    return () => ro?.disconnect()
  }, [])

  const side = phone ? Math.max(160, Math.min(330, box.w - 60, box.h - 40)) : Math.min(DESK.circle, box.w - 40, box.h - 40)
  // The cover's band: the box's width less a margin (520 on a computer), a third as tall.
  const bandW = phone ? Math.max(200, box.w - 32) : Math.min(DESK.w - 40, box.w - 40)
  const frame: Size = shape === 'cover' ? { w: bandW, h: bandW / COVER_RATIO } : { w: side, h: side }

  // As drawn, the photo starts filling the box (at most ×2); zoom 1 is the circle just covered.
  const fitted = useRef(false)
  useEffect(() => {
    if (fitted.current || !areaRef.current?.getBoundingClientRect().width) return
    fitted.current = true
    const s0 = baseScale(photo.size, frame)
    setZoom(capZoom(Math.min(2, Math.max(box.w / (photo.size.w * s0), box.h / (photo.size.h * s0)))))
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the frame is a new object each render; its size follows `box`
  }, [box, frame.w, frame.h, photo.size])
  const scale = baseScale(photo.size, frame) * zoom
  const o = clampOffset(offset, photo.size, frame, zoom)

  const setZoomAround = (next: number, focal: Point) => {
    const z = capZoom(next)
    setOffset((prev) => clampOffset(zoomAround(clampOffset(prev, photo.size, frame, zoom), zoom, z, focal), photo.size, frame, z))
    setZoom(z)
  }

  const local = (e: { clientX: number; clientY: number }): Point => {
    const r = areaRef.current?.getBoundingClientRect()
    return r ? { x: e.clientX - r.left - r.width / 2, y: e.clientY - r.top - r.height / 2 } : { x: 0, y: 0 }
  }

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture?.(e.pointerId)
    pointers.current.set(e.pointerId, local(e))
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()] as [Point, Point]
      pinch.current = { dist: Math.hypot(a.x - b.x, a.y - b.y) || 1, zoom }
    }
  }
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const prev = pointers.current.get(e.pointerId)
    if (!prev) return
    const now = local(e)
    pointers.current.set(e.pointerId, now)
    if (pointers.current.size >= 2 && pinch.current) {
      const [a, b] = [...pointers.current.values()] as [Point, Point]
      const dist = Math.hypot(a.x - b.x, a.y - b.y) || 1
      setZoomAround(pinch.current.zoom * (dist / pinch.current.dist), { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
      return
    }
    setOffset((p) => clampOffset({ x: p.x + now.x - prev.x, y: p.y + now.y - prev.y }, photo.size, frame, zoom))
  }
  const onPointerUp = (e: PointerEvent<HTMLDivElement>) => {
    pointers.current.delete(e.pointerId)
    if (pointers.current.size < 2) pinch.current = null
  }
  const onWheel = (e: WheelEvent<HTMLDivElement>) => {
    if (phone) return
    setZoomAround(zoom * (e.deltaY < 0 ? 1.08 : 1 / 1.08), local(e))
  }
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = 12
    const d: Record<string, Point> = { ArrowLeft: { x: -step, y: 0 }, ArrowRight: { x: step, y: 0 }, ArrowUp: { x: 0, y: -step }, ArrowDown: { x: 0, y: step } }
    const m = d[e.key]
    if (m) { e.preventDefault(); setOffset((p) => clampOffset({ x: p.x + m.x, y: p.y + m.y }, photo.size, frame, zoom)) }
    else if (e.key === '+' || e.key === '=') { e.preventDefault(); setZoomAround(zoom + 0.2, { x: 0, y: 0 }) }
    else if (e.key === '-') { e.preventDefault(); setZoomAround(zoom - 0.2, { x: 0, y: 0 }) }
  }

  const use = async () => {
    if (busy) return
    setBusy(true)
    const r = cropFrameRect(photo.size, frame, zoom, o)
    try { await onUse({ ...r, size: r.sw }) } finally { setBusy(false) }
  }

  // The logo's corners as on its square everywhere (22 %); the cover's as on the page's card.
  const radius = shape === 'logo' ? frame.w * 0.22 : 12
  const imgW = photo.size.w * scale
  const imgH = photo.size.h * scale
  const area = (
    <div
      ref={areaRef}
      role="application"
      aria-label={phone ? W.cropHintPhone : W.cropHintComputer}
      tabIndex={0}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onWheel={onWheel}
      onKeyDown={onKey}
      className={`relative cursor-grab touch-none select-none overflow-hidden outline-none focus-visible:ring-2 focus-visible:ring-secondary active:cursor-grabbing ${phone ? 'w-full' : 'h-[340px] w-full rounded-2xl bg-[#111]'}`}
      style={phone ? { height: Math.min(330, box.w - 60) + 90 } : undefined}
      data-testid="crop-area"
    >
      <img
        src={photo.url}
        alt=""
        draggable={false}
        className="pointer-events-none absolute left-1/2 top-1/2 max-w-none"
        style={{ width: imgW, height: imgH, transform: `translate(${o.x - imgW / 2}px, ${o.y - imgH / 2}px)` }}
      />
      {/* The veil outside the kept shape (a gradient or a mask, not a huge shadow, which phones clip) and the white ring. */}
      {shape === 'circle' ? (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{ background: `radial-gradient(circle at center, transparent ${frame.w / 2}px, rgba(0,0,0,.6) ${frame.w / 2 + 0.5}px)` }}
        />
      ) : (
        <svg aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full" data-crop-shape={shape}>
          <defs>
            <mask id={`crop-veil-${shape}`}>
              <rect width="100%" height="100%" fill="white" />
              <rect x={box.w / 2 - frame.w / 2} y={box.h / 2 - frame.h / 2} width={frame.w} height={frame.h} rx={radius} fill="black" />
            </mask>
          </defs>
          <rect width="100%" height="100%" fill="rgba(0,0,0,.6)" mask={`url(#crop-veil-${shape})`} />
        </svg>
      )}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-1/2"
        style={{ width: frame.w + 4, height: frame.h + 4, marginLeft: -frame.w / 2 - 2, marginTop: -frame.h / 2 - 2, borderRadius: shape === 'circle' ? '50%' : radius + 2, boxShadow: 'inset 0 0 0 2px #fff' }}
      />
    </div>
  )

  if (phone) {
    return (
      <div className="flex h-full flex-col bg-[#111] text-white" style={{ paddingTop: 'env(safe-area-inset-top, 0px)', paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}>
        <div className="relative flex h-12 shrink-0 items-center justify-center px-4">
          <button type="button" onClick={onClose} className="absolute left-2 min-h-11 px-2 font-sans text-base text-white">{W.cancel}</button>
          <h2 tabIndex={-1} className="font-sans text-[17px] font-medium text-white outline-none">{title}</h2>
        </div>
        <div className="min-h-0 flex-1 pt-3">{area}</div>
        {warning && <div className="shrink-0 px-4 pt-4">{warning}</div>}
        <p className="shrink-0 px-6 pt-4 text-center font-sans text-[15px] leading-[21px] text-white/80">{W.cropHintPhone}</p>
        <div className="flex shrink-0 flex-col gap-2 px-4 pb-6 pt-5">
          {refuse
            ? <Button variant="main" className="w-full" onClick={onOther}>{W.other}</Button>
            : <>
                <Button variant="main" className="w-full" onClick={use} isLoading={busy} disabled={busy}>{useLabel}</Button>
                <Button variant="ghost" className="w-full !text-white hover:!bg-white/10" onClick={onOther} disabled={busy}>{W.other}</Button>
              </>}
        </div>
      </div>
    )
  }

  return (
    <div className="rounded-2xl bg-white p-6 shadow-large sm:p-[30px]">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 tabIndex={-1} className="font-serif text-[22px] font-normal leading-snug text-ink outline-none">{title}</h2>
          <p className="mt-0.5 font-sans text-sm text-ink-secondary">{hint}</p>
        </div>
        <button type="button" onClick={onClose} aria-label="Cerrar" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-ink-secondary hover:bg-black/5 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary">
          <X className="h-6 w-6" />
        </button>
      </div>
      <div className="mt-4">{area}</div>
      <div className="mt-4 flex items-center gap-3">
        <ImageIcon aria-hidden="true" className="h-4 w-4 shrink-0 text-ink-secondary" />
        <input
          type="range"
          min={1}
          max={maxZoom}
          step={0.01}
          value={zoom}
          aria-label={W.zoom}
          onChange={(e) => setZoomAround(Number(e.target.value), { x: 0, y: 0 })}
          className="h-6 flex-1 cursor-pointer appearance-none rounded bg-transparent outline-none focus-visible:ring-2 focus-visible:ring-secondary [&::-webkit-slider-runnable-track]:h-1.5 [&::-webkit-slider-runnable-track]:rounded-full [&::-webkit-slider-runnable-track]:bg-transparent [&::-webkit-slider-thumb]:-mt-[9px] [&::-webkit-slider-thumb]:h-6 [&::-webkit-slider-thumb]:w-6 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:shadow-[0_1px_4px_rgba(0,0,0,.25),inset_0_0_0_2px_var(--color-secondary)] [&::-moz-range-track]:h-1.5 [&::-moz-range-track]:rounded-full [&::-moz-range-track]:bg-surface-strong [&::-moz-range-progress]:h-1.5 [&::-moz-range-progress]:rounded-full [&::-moz-range-progress]:bg-secondary [&::-moz-range-thumb]:h-6 [&::-moz-range-thumb]:w-6 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-none [&::-moz-range-thumb]:bg-white [&::-moz-range-thumb]:shadow-[0_1px_4px_rgba(0,0,0,.25),inset_0_0_0_2px_var(--color-secondary)]"
          style={{ background: `linear-gradient(to right, var(--color-secondary) ${maxZoom > 1 ? ((zoom - 1) / (maxZoom - 1)) * 100 : 0}%, var(--color-surface-strong) 0) center / 100% 6px no-repeat` }}
        />
        <ImageIcon aria-hidden="true" className="h-[22px] w-[22px] shrink-0 text-ink-secondary" />
      </div>
      {warning && <div className="mt-3.5">{warning}</div>}
      <div className="mt-5 flex flex-wrap justify-end gap-2.5">
        {refuse
          ? <>
              <Button variant="ghost" onClick={onClose}>{W.cancel}</Button>
              <Button variant="main" className="min-w-[200px]" onClick={onOther}>{W.other}</Button>
            </>
          : <>
              <Button variant="ghost" onClick={onOther} disabled={busy}>{W.other}</Button>
              <Button variant="main" className="min-w-[200px]" onClick={use} isLoading={busy} disabled={busy}>{useLabel}</Button>
            </>}
      </div>
    </div>
  )
}
