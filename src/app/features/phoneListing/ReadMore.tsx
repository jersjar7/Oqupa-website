// VAR-03 (concept m-w-listing-2) — the description at phone width: a few lines,
// then «Leer más» in green. Short text shows whole, with no link.
import { useState } from 'react'
import { PHONE_LISTING_WORDS } from './phoneListing'

const SHORT = 180

export default function ReadMore({ text }: { text: string }) {
  const [open, setOpen] = useState(false)
  const long = text.length > SHORT
  return (
    <div className="max-w-[640px]">
      <p className={`whitespace-pre-line font-sans text-base leading-relaxed text-ink ${long && !open ? 'line-clamp-4' : ''}`}>{text}</p>
      {long && (
        <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="mt-1.5 min-h-11 font-sans text-[14.5px] font-medium text-secondary">
          {open ? PHONE_LISTING_WORDS.readLess : PHONE_LISTING_WORDS.readMore}
        </button>
      )}
    </div>
  )
}
