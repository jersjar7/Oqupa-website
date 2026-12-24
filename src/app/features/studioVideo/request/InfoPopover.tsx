// STU-WEB-REQ — the small «i» at the end of each «Qué incluir» option and the card it opens, from the FINAL drawings Z72
// (m-w-z-ea-v-opciones-info, phone) and Z73 (w-z-ea-v-revisa-info, computer). The icon stays on the same line as the option's last
// word: a 28 px round tap target holding a green lucide «info» (17 px); while the card is open a soft green circle (#E3EDE7) sits
// behind it. The card is white with a thin border and a pointer, centred ABOVE the icon, radius 12, padding 12×14, Gotham Book 14/20
// on a phone and 15/21 on a computer (340 px wide on a computer). On a phone the card shifts sideways to stay inside the screen and its
// pointer moves with it, still pointing at the icon (Z72). Tapping outside closes it, and so does Escape.
const EDGE = 8
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { Info } from 'lucide-react'
import { FOCUS_RING } from '@/app/components/ui/states'
import { INFO } from './videoWords'

export default function InfoPopover({ option, text }: { option: string; text: string }) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLSpanElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const card = useRef<HTMLSpanElement>(null)
  const [shift, setShift] = useState(0)
  const id = useId()

  // Centred above the icon first; if that leaves the screen, slide it back inside (the pointer stays on the icon).
  useLayoutEffect(() => {
    if (!open || !card.current) { setShift(0); return }
    const r = card.current.getBoundingClientRect()
    const left = r.left - shift
    const right = r.right - shift
    const vw = document.documentElement.clientWidth || window.innerWidth
    setShift(left < EDGE ? EDGE - left : right > vw - EDGE ? vw - EDGE - right : 0)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- measured once per opening
  }, [open])

  useEffect(() => {
    if (!open) return
    const outside = (e: Event) => { if (root.current && !root.current.contains(e.target as Node)) setOpen(false) }
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); button.current?.focus() } }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', key)
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', key) }
  }, [open])

  return (
    <span ref={root} className="relative inline-flex align-middle">
      <button
        ref={button}
        type="button"
        aria-label={INFO.label(option)}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => setOpen((v) => !v)}
        className={`inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-full text-secondary transition-colors ${open ? 'bg-[#E3EDE7]' : ''} ${FOCUS_RING}`}
      >
        <Info aria-hidden="true" className="h-[17px] w-[17px]" strokeWidth={2} />
      </button>
      {open && (
        <span
          id={id}
          ref={card}
          role="note"
          style={{ transform: `translateX(calc(-50% + ${shift}px))` }}
          className="absolute bottom-full left-1/2 z-30 mb-2 block w-[236px] whitespace-normal rounded-xl border border-separator/70 bg-white px-3.5 py-3 text-left font-sans text-sm font-normal leading-5 text-ink shadow-medium sm:w-[340px] sm:text-[15px] sm:leading-[21px]"
        >
          {text}
          <span aria-hidden="true" style={{ left: `calc(50% - ${shift}px)` }} className="absolute top-full -mt-[5px] size-2.5 -translate-x-1/2 rotate-45 border-b border-r border-separator/70 bg-white" />
        </span>
      )}
    </span>
  )
}
