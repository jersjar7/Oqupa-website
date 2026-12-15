import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { X } from 'lucide-react'
import appIcon from '@/assets/images/oqupa-app-icon.png'
import { FOCUS_RING } from '@/app/components/ui/states'
import { countPageView, openAppHref, rememberDismissal, shouldShowStrip } from './getApp'

/** The strip's height; the page below moves down by exactly this much. */
export const STRIP_HEIGHT = 68

/**
 * VAR-01 — the Android "get the app" strip (concept m-w-getapp): the real
 * app icon, one benefit the website cannot match, ABRIR and an X. It sits
 * right under the header and pushes the page down rather than covering it.
 * Phone width only; never on iPhone (Apple's banner does that job).
 */
export default function GetAppStrip({ enabled }: { enabled: boolean }) {
  const { pathname } = useLocation()
  const [view, setView] = useState(0)
  const [closed, setClosed] = useState(false)
  const [top, setTop] = useState(64)
  const counted = useRef<string | null>(null)

  // One page view per address, counted whether or not the strip may show,
  // so the first page from a link is always number 1.
  useEffect(() => {
    if (counted.current === pathname) return
    counted.current = pathname
    setView(countPageView())
  }, [pathname])

  const show = enabled && !closed && view > 0 && shouldShowStrip({ ua: navigator.userAgent, pageView: view })

  // Right under the header, whatever its height on this page.
  useLayoutEffect(() => {
    if (!show) return
    const header = document.querySelector('header')
    if (!header) return
    const measure = () => setTop(header.getBoundingClientRect().height)
    measure()
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null
    ro?.observe(header)
    return () => ro?.disconnect()
  }, [show])

  // The page moves down by the strip's height (Layout pads <main> with it).
  useEffect(() => {
    const root = document.documentElement
    if (show) root.style.setProperty('--getapp-strip', `${STRIP_HEIGHT}px`)
    else root.style.removeProperty('--getapp-strip')
    return () => { root.style.removeProperty('--getapp-strip') }
  }, [show])

  if (!show) return null
  return (
    <aside
      aria-label="Oqupa en la app"
      data-testid="getapp-strip"
      className="fixed inset-x-0 z-[45] flex items-center gap-2 border-b border-green-soft2 bg-green-soft pr-0.5 pl-3 md:hidden print:hidden"
      style={{ top, height: STRIP_HEIGHT }}
    >
      <img src={appIcon} alt="" aria-hidden="true" className="size-[42px] shrink-0 rounded-[10px] shadow-[0_0_0_1px_var(--color-border)]" />
      <div className="min-w-0 flex-1">
        <p className="font-sans text-[14.5px] font-medium leading-[18px] text-ink">Oqupa en la app</p>
        <p className="truncate font-sans text-[12.5px] leading-4 text-ink-secondary">Te avisamos si baja de precio</p>
      </div>
      <a
        href={openAppHref(pathname)}
        // A 44 px tap area around the 34 px pill.
        className="group flex h-11 shrink-0 items-center rounded-full outline-none"
      >
        <span className={`inline-flex h-[34px] items-center rounded-full bg-secondary px-3 font-sans text-xs font-bold uppercase tracking-[1px] text-white group-hover:bg-green-d group-focus-visible:ring-2 group-focus-visible:ring-secondary group-focus-visible:ring-offset-2`}>
          Abrir
        </span>
      </a>
      <button
        type="button"
        aria-label="Cerrar"
        onClick={() => {
          rememberDismissal()
          setClosed(true)
        }}
        className={`flex size-11 shrink-0 items-center justify-center rounded-full text-ink-secondary hover:bg-green-soft2 ${FOCUS_RING}`}
      >
        <X aria-hidden="true" className="h-[18px] w-[18px]" />
      </button>
    </aside>
  )
}
