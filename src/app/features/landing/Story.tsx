// LAND-W — the lateral story: an ordinary vertical scroll runway drives a sideways
// filmstrip of slides, with a chip rail that stays in step. No scroll hijacking, no
// timers. Ported from the prototype's story.js; the arithmetic is in landingLogic.ts.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { activeSceneFor, chipScrollTarget, storyPosition } from './landingLogic'
import type { StorySlide } from './landingContent'
import { useOpenView } from './ImageViewer'
import { CHIP, CHIP_IDLE, CHIP_ON } from '@/app/components/ui/Chip'

const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
const clamp = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n))

/** `tone`: `dark` on a green band (selected chip cream, the rest outlined in cream). `topInset`: px of fixed bar over the top of the page that the pinned stage must stay clear of (the phone landing's top bar). */
export default function Story({ id, label, items, reverse = false, topInset = 0, tone = 'light' }: { id: string; label: string; items: readonly StorySlide[]; reverse?: boolean; topInset?: number; tone?: 'light' | 'dark' }) {
  const openView = useOpenView()
  const rootRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const trackRef = useRef<HTMLDivElement>(null)
  const railRef = useRef<HTMLDivElement>(null)
  const geo = useRef({ pinTop: 0, step: 1, runway: 0, flow: false })
  const activeRef = useRef(0)
  const [active, setActive] = useState(0)
  const [flow, setFlow] = useState(false)
  const n = items.length
  // The site's own chip look (Chip.tsx): selected green; on a green band, cream.
  const chipOn = tone === 'dark' ? 'bg-cream text-secondary' : CHIP_ON
  const chipIdle = tone === 'dark' ? 'bg-transparent text-white inset-ring-1 inset-ring-white/60 hover:bg-white/10' : CHIP_IDLE

  const setScene = useCallback((i: number) => {
    activeRef.current = i
    trackRef.current?.style.setProperty('--scene', String(i))
    setActive(i)
    const rail = railRef.current
    const chip = rail?.children[i] as HTMLElement | undefined
    if (rail && chip && rail.scrollWidth > rail.clientWidth) {
      rail.scrollTo({ left: Math.max(0, chip.offsetLeft + chip.offsetWidth / 2 - rail.clientWidth / 2), behavior: reducedMotion() ? 'instant' : 'smooth' })
    }
  }, [])

  const update = useCallback(() => {
    const root = rootRef.current
    if (!root || geo.current.flow) return
    const g = geo.current
    const top = root.getBoundingClientRect().top
    const position = storyPosition({ rootTop: top, pinTop: g.pinTop, step: g.step }, n)
    const next = activeSceneFor(position, activeRef.current, n)
    if (next !== activeRef.current) setScene(next)
    root.style.setProperty('--progress', String((position + 0.3) / (n - 0.7)))
  }, [n, setScene])

  const measure = useCallback(() => {
    const root = rootRef.current
    const stage = stageRef.current
    if (!root || !stage) return
    const vh = window.innerHeight - topInset
    root.classList.remove('is-flow')
    root.style.height = ''
    const h = Math.ceil(stage.getBoundingClientRect().height)
    const g = geo.current
    if (h > vh - 8) {
      // A slide that cannot fit on this screen: the same chips, a normal vertical stack.
      g.flow = true
      root.classList.add('is-flow')
      root.style.height = 'auto'
      setFlow(true)
      return
    }
    g.flow = false
    setFlow(false)
    g.pinTop = topInset + Math.max(4, Math.min(110, (vh - h) / 2))
    g.step = Math.max(220, Math.min(540, vh * (window.innerWidth <= 620 ? 0.64 : 0.57)))
    g.runway = Math.ceil(h + g.step * (n - 1 + 0.55))
    root.style.setProperty('--pin-top', g.pinTop + 'px')
    root.style.height = g.runway + 'px'
    update()
  }, [n, update, topInset])

  useLayoutEffect(() => {
    measure()
  }, [measure])

  useEffect(() => {
    let frame = 0
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(() => { frame = 0; update() }) }
    let mframe = 0
    const onResize = () => { cancelAnimationFrame(mframe); mframe = requestAnimationFrame(measure) }
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onResize, { passive: true })
    void document.fonts?.ready.then(onResize)
    window.addEventListener('load', onResize, { once: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onResize)
      cancelAnimationFrame(frame)
      cancelAnimationFrame(mframe)
    }
  }, [measure, update])

  const goTo = (i: number) => {
    const root = rootRef.current
    if (!root) return
    const behavior: ScrollBehavior = reducedMotion() ? 'instant' : 'smooth'
    if (geo.current.flow) {
      root.querySelectorAll('.story-slide')[i]?.scrollIntoView({ block: 'start', behavior })
      setScene(i)
      return
    }
    const g = geo.current
    window.scrollTo({ top: chipScrollTarget({ rootTop: root.getBoundingClientRect().top, scrollY: window.scrollY, pinTop: g.pinTop, step: g.step }, i), behavior })
  }

  return (
    <div ref={rootRef} className={`scroll-showcase${reverse ? ' reverse' : ''}${tone === 'dark' ? ' is-dark' : ''}`} id={id} aria-label={label}>
      <div className="lateral-stage" ref={stageRef}>
        <div className="chip-rail" role="group" aria-label="Vistas del producto" ref={railRef}>
          {items.map(([chip], i) => (
            <button key={chip} type="button" className={`story-chip ${CHIP} h-10 text-[12px]! uppercase tracking-[.08em] ${active === i ? `is-active ${chipOn}` : chipIdle}`} data-label={chip} aria-current={active === i} onClick={() => goTo(i)}>
              <span>{chip}</span>
            </button>
          ))}
        </div>
        <div className="lateral-viewport">
          <div className="lateral-track" ref={trackRef}>
            {items.map(([chip, view, title, text, points], i) => (
              <article key={chip} className="story-slide" aria-label={chip} aria-hidden={!flow && active !== i} inert={!flow && active !== i}>
                <div className="slide-copy">
                  <h3>{title}</h3>
                  <p>{text}</p>
                  <ul className="feature-list">{points.map((f) => <li key={f}>{f}</li>)}</ul>
                </div>
                <button type="button" className="slide-image" aria-label={`Ampliar vista: ${chip}`} onClick={() => openView(view, chip)}>
                  <img src={`/landing/views/${view}.webp`} alt={`Vista de concepto: ${chip}`} decoding="async" loading={i < 2 ? 'eager' : 'lazy'} />
                </button>
              </article>
            ))}
          </div>
        </div>
        <div className="story-footer">
          <span className="story-hint">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="M12 3v17m-5-5 5 5 5-5" /></svg> Sigue deslizando para descubrir más
          </span>
          <div className="story-progress" aria-hidden="true"><span /></div>
          <span className="story-count" aria-hidden="true">{active + 1} / {n}</span>
        </div>
      </div>
    </div>
  )
}

export { clamp }
