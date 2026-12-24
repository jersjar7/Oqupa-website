// STU-WEB-REQ — the list behind «Elegir propiedad». NOT DRAWN in the concept PDFs (storyboard W1: «needs a drawing»); built only from
// the app's existing window and list rows so the flow can be tested, and logged in missing-designs.md. Her own active listings, or
// her inmobiliaria's.
import { useEffect, useState } from 'react'
import { Home } from 'lucide-react'
import Modal from '@/app/components/ui/Modal'
import Button from '@/app/components/ui/Button'
import { PageSkeleton } from '@/app/components/ui/EmptyState'
import { FOCUS_RING } from '@/app/components/ui/states'
import { thumbnail } from '@/lib/imageUrl'
import { loadVideoListings, type VideoListing } from './videoListings'
import { CREAR } from './videoWords'

export default function PropertyPicker({ open, uid, inmId, onPick, onClose }: { open: boolean; uid: string; inmId: string | null; onPick: (l: VideoListing) => void; onClose: () => void }) {
  const [rows, setRows] = useState<VideoListing[] | 'error' | null>(null)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    if (!open) return
    let stopped = false
    setRows(null)
    loadVideoListings({ uid, inmId }).then((r) => { if (!stopped) setRows(r) }, () => { if (!stopped) setRows('error') })
    return () => { stopped = true }
  }, [open, uid, inmId, attempt])

  return (
    <Modal isOpen={open} onClose={onClose} title={CREAR.pickTitle} placement="sheet">
      <div data-testid="picker">
        {rows === null && <PageSkeleton rows={3} />}
        {rows === 'error' && (
          <div className="py-4 text-center">
            <p className="font-sans text-[15px] text-ink-secondary">{CREAR.pickFailed}</p>
            <Button variant="outline" size="sm" className="mt-3" onClick={() => setAttempt((n) => n + 1)}>{CREAR.retry}</Button>
          </div>
        )}
        {Array.isArray(rows) && rows.length === 0 && <p className="py-4 font-sans text-[15px] text-ink-secondary">{CREAR.pickEmpty}</p>}
        {Array.isArray(rows) && rows.length > 0 && (
          <ul className="flex max-h-[60vh] flex-col gap-1 overflow-y-auto">
            {rows.map((l) => (
              <li key={l.id}>
                <button type="button" onClick={() => onPick(l)} className={`flex w-full cursor-pointer items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-green-soft ${FOCUS_RING}`}>
                  {l.photoRef
                    ? <img src={thumbnail(l.photoRef)} alt="" className="size-12 shrink-0 rounded-lg object-cover" />
                    : <span aria-hidden="true" className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-surface-muted text-ink-tertiary"><Home className="h-5 w-5" /></span>}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-sans text-base font-medium text-ink">{l.title}</span>
                    <span className="block font-sans text-sm text-ink-secondary">{l.photos} {l.photos === 1 ? 'foto' : 'fotos'}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Modal>
  )
}
