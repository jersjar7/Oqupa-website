import { useEffect, useState } from 'react'

/**
 * A QR drawn here from our own text (lazy: only the pages that show one load
 * the library). Ink #1A1A1A on white, level M — the printed QR's style
 * (ACC-08). `text` is always built by lib/publicPages from this site's origin.
 */
export default function QrCode({ text, label, className = 'h-[120px] w-[120px]' }: { text: string; label: string; className?: string }) {
  const [svg, setSvg] = useState<string | null>(null)
  useEffect(() => {
    let live = true
    import('qrcode')
      .then((q) => q.toString(text, { type: 'svg', margin: 0, errorCorrectionLevel: 'M', color: { dark: '#1A1A1A', light: '#FFFFFF' } }))
      .then((out) => { if (live) setSvg(out) })
      .catch(() => { if (live) setSvg(null) })
    return () => { live = false }
  }, [text])
  return (
    <div
      role="img"
      aria-label={label}
      data-qr-text={text}
      className={`flex-none bg-white [&_svg]:h-full [&_svg]:w-full ${className}`}
      // Our own string, turned into an SVG by the qrcode library: no outside HTML.
      dangerouslySetInnerHTML={svg ? { __html: svg } : undefined}
    />
  )
}
