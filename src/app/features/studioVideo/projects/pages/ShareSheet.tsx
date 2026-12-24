// STU-WEB-PROJ — «Descargar o compartir» for a video (concept m-w-sb3-compartir). Descargar saves the file; WhatsApp and «Más
// aplicaciones» carry her message and the property's public page, and «Copiar enlace» copies that same page (Z74 draws the four rows).
// A public link to the video file itself is NOT made: the rule for it (who may open it, what it shows once the property is sold or
// the video deleted) is undecided (storyboard Paso 9, gap), so the link is always the property's own public page.
import { useState } from 'react'
import { ChevronRight, Copy, Download, Share2 } from 'lucide-react'
import Modal from '@/app/components/ui/Modal'
import { FOCUS_RING } from '@/app/components/ui/states'
import { WhatsAppGlyph } from '@/app/features/share/WhatsAppGlyph'
import { copyText, openTab, whatsAppShareUrl } from '@/app/features/share/shareKit'
import { mmss } from '../projectsLib'
import { SHARE } from '../projectsWords'

export type ShareDeps = { download: () => Promise<'downloaded' | 'opened' | 'failed'> }

function Row({ icon, title, line, onClick, disabled }: { icon: React.ReactNode; title: string; line?: string; onClick: () => void; disabled?: boolean }) {
  return (
    <li>
      <button type="button" onClick={onClick} disabled={disabled} className={`flex w-full cursor-pointer items-center gap-4 px-4 py-3 text-left disabled:opacity-60 ${FOCUS_RING}`}>
        <span aria-hidden="true" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-green-soft text-green-d">{icon}</span>
        <span className="min-w-0 flex-1"><span className="block font-sans text-lg font-medium leading-6 text-ink">{title}</span>{line && <span className="block font-sans text-base leading-5 text-ink-secondary">{line}</span>}</span>
        <ChevronRight aria-hidden="true" className="h-5 w-5 shrink-0 text-ink-secondary" />
      </button>
    </li>
  )
}

export default function ShareSheet({ open, onClose, title, versionNumber, seconds, posterUrl, propertyLink, download }: {
  open: boolean; onClose: () => void; title: string; versionNumber: number; seconds: number | null; posterUrl: string | null; propertyLink: string | null; download: ShareDeps['download']
}) {
  const [note, setNote] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function'
  const message = propertyLink ? SHARE.message(title, propertyLink) : ''
  const sub = [title, `versión ${versionNumber}`, seconds !== null ? mmss(seconds) : null].filter(Boolean).join(' · ')

  async function doDownload() {
    setBusy(true); setNote(null)
    const r = await download()
    setNote(r === 'downloaded' ? SHARE.downloaded : r === 'opened' ? SHARE.opened : SHARE.failed)
    setBusy(false)
  }
  async function copy() {
    setNote((await copyText(propertyLink ?? '')) ? SHARE.copied : SHARE.copyFailed)
  }
  async function more() {
    try { await navigator.share({ title, text: SHARE.message(title, ''), url: propertyLink ?? undefined }) } catch { /* cancelled */ }
  }

  return (
    <Modal isOpen={open} onClose={onClose} placement="sheet" grabber ariaLabel={SHARE.title}>
      <div className="flex items-center gap-4">
        {posterUrl && <img src={posterUrl} alt="" className="h-14 w-14 shrink-0 rounded-xl object-cover" />}
        <div className="min-w-0"><h2 className="font-serif text-2xl font-normal leading-8 text-ink">{SHARE.title}</h2><p className="font-sans text-base leading-5 text-ink-secondary">{sub}</p></div>
      </div>
      <ul className="mt-4 divide-y divide-border rounded-[20px] border border-border bg-white">
        <Row icon={<Download className="h-6 w-6" />} title={SHARE.rows.download.title} line={SHARE.rows.download.line} onClick={() => { void doDownload() }} disabled={busy} />
        {propertyLink && <Row icon={<WhatsAppGlyph size={24} />} title={SHARE.rows.whatsapp.title} line={SHARE.rows.whatsapp.line} onClick={() => { openTab(whatsAppShareUrl(message)) }} />}
        {propertyLink && canShare && <Row icon={<Share2 className="h-6 w-6" />} title={SHARE.rows.more.title} line={SHARE.rows.more.line} onClick={() => { void more() }} />}
        {propertyLink && <Row icon={<Copy className="h-6 w-6" />} title={SHARE.rows.copy.title} onClick={() => { void copy() }} />}
      </ul>
      {note && <p role="status" className="mt-3 font-sans text-base leading-6 text-ink">{note}</p>}
    </Modal>
  )
}
