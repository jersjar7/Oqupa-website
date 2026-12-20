// LAND-M — the phone's hero, shown on the first visit only (concept m-w-land-hero, L137).
// It is never removed: it stays at the top of the page. A tap does nothing; only the button,
// a deliberate swipe up of about 60 px, or the 4.5 s clock moves on, with a smooth scroll.
// A finger held on the screen pauses the clock. The rules are in phoneLandingLogic.ts.
import { useEffect, useRef } from 'react'
import logo from '@/assets/images/Oqupa_FullLogo_multicolor.webp'
import { heroReduce, heroRemaining, heroStart, type HeroEvent, type HeroState } from './phoneLandingLogic'

const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

export default function PhoneHero({ onDone }: { onDone?: () => void }) {
  const heroRef = useRef<HTMLDivElement>(null)
  const barRef = useRef<HTMLDivElement>(null)
  const cue = useRef<() => void>(() => {})

  useEffect(() => {
    const root = document.documentElement
    let state: HeroState = heroStart(performance.now())
    let timer = 0
    let startY: number | null = null
    const cleanups: Array<() => void> = []

    const finish = () => {
      clearTimeout(timer)
      cleanups.forEach((c) => c())
      root.classList.remove('nm-lock')
      barRef.current?.classList.add('m-gone')
      const top = heroRef.current?.offsetHeight ?? window.innerHeight
      window.scrollTo({ top, behavior: reduced() ? 'instant' : 'smooth' })
      onDone?.()
    }
    const dispatch = (e: HeroEvent) => {
      const next = heroReduce(state, e, performance.now())
      if (next === state) return
      state = next
      if (state.phase === 'done') return finish()
      clearTimeout(timer)
      barRef.current?.classList.toggle('paused', state.phase === 'paused')
      if (state.phase === 'counting') timer = window.setTimeout(() => dispatch({ type: 'tick' }), heroRemaining(state, performance.now()) + 8)
    }
    const on = <K extends keyof WindowEventMap>(type: K, fn: (e: WindowEventMap[K]) => void) => {
      window.addEventListener(type, fn as EventListener, { passive: true })
      cleanups.push(() => window.removeEventListener(type, fn as EventListener))
    }

    root.classList.add('nm-lock')
    timer = window.setTimeout(() => dispatch({ type: 'tick' }), heroRemaining(state, performance.now()) + 8)
    on('touchstart', (e) => { startY = e.touches[0]?.clientY ?? null; dispatch({ type: 'hold' }) })
    on('touchmove', (e) => { if (startY !== null && e.touches[0]) dispatch({ type: 'swipe', dy: startY - e.touches[0].clientY }) })
    for (const t of ['touchend', 'touchcancel'] as const) on(t, () => { startY = null; dispatch({ type: 'release' }) })
    on('mousedown', () => dispatch({ type: 'hold' }))
    on('mouseup', () => dispatch({ type: 'release' }))
    on('wheel', (e) => { if (e.deltaY >= 60) dispatch({ type: 'swipe', dy: e.deltaY }) })
    on('keydown', (e) => { if (['ArrowDown', 'PageDown', ' '].includes(e.key)) dispatch({ type: 'cue' }) })
    cue.current = () => dispatch({ type: 'cue' })
    return () => { clearTimeout(timer); cleanups.forEach((c) => c()); root.classList.remove('nm-lock') }
  }, [onDone])

  return (
    <div id="m-hero" ref={heroRef} className="m-cover" role="region" aria-label="Bienvenida" data-testid="phone-hero">
      <a className="m-herologo" href="/"><img src={logo} alt="Oqupa" /></a>
      <h1>El hogar del<br /><i>mercado inmobiliario.</i></h1>
      <p className="m-sub">Encuentra propiedades de distintas inmobiliarias, asesores y propietarios en un solo lugar.</p>
      <button type="button" className="m-cue" onClick={() => cue.current()}>Ver el mapa <span>↓</span></button>
      <div className="m-timer" ref={barRef}><i /></div>
    </div>
  )
}
