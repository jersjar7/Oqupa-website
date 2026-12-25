// STU-WEB-REQ — loads one video request and, while the photo check runs, asks again every few seconds (it takes seconds,
// not minutes; up to five minutes, then it counts as failed and nothing was charged).
import { useCallback, useEffect, useRef, useState } from 'react'
import { readRequest, type Ctx, type VideoRequest } from '../studioVideoApi'
import { loadVideoListing, type VideoListing } from './videoListings'
import { pollUntil } from './videoLib'

export type RequestView =
  | { kind: 'loading'; analyzing?: boolean }
  | { kind: 'error'; code: string }
  | { kind: 'timeout' }
  | { kind: 'ok'; request: VideoRequest; listing: VideoListing | null }

export function useVideoRequest(ctx: Ctx, requestId: string): { view: RequestView; reload: () => void } {
  const [view, setView] = useState<RequestView>({ kind: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const listing = useRef<{ id: string; value: VideoListing | null } | null>(null)

  useEffect(() => {
    let stopped = false
    setView({ kind: 'loading' })
    void (async () => {
      let last: VideoRequest | null = null
      const outcome = await pollUntil(async () => {
        const r = await readRequest(ctx, requestId)
        if (stopped) return true
        if (!r.ok) { setView({ kind: 'error', code: r.code }); return true }
        last = r.request
        if (r.request.state === 'analyzing') setView({ kind: 'loading', analyzing: true })
        return r.request.state !== 'analyzing'
      }, { isStopped: () => stopped })
      if (stopped || outcome === 'stopped') return
      if (outcome === 'timeout' || !last) { if (outcome === 'timeout') setView({ kind: 'timeout' }); return }
      const req: VideoRequest = last
      if (!listing.current || listing.current.id !== req.listingId) {
        listing.current = { id: req.listingId, value: await loadVideoListing(req.listingId).catch(() => null) }
      }
      if (!stopped) setView({ kind: 'ok', request: req, listing: listing.current.value })
    })()
    return () => { stopped = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- ctx is rebuilt each render; its two strings are the identity
  }, [ctx.accountKey, ctx.uid, requestId, attempt])

  return { view, reload: useCallback(() => setAttempt((n) => n + 1), []) }
}
