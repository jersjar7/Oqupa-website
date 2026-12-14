// IA-17 — «Avísame cuando esté» (boards w-ch-home, w-ch-ig): one click records
// her interest in the channel (channelInterestService). Once recorded, the
// button gives way to one quiet line that promises no date. A refusal shows
// the server's words and leaves the button; an answer that never came is sent
// again with the same key, so the server records it once.
import { useRef, useState } from 'react'
import { CheckCircle2 } from 'lucide-react'
import { Button } from '@/app/components/ui'
import { newIdempotencyKey } from '@/app/features/activity/services/undoService'
import { useAuthStore } from '@/stores/authStore'
import { COPY } from '../channelPreviewWords'
import { notifyWhenReady, type InterestFeature } from '../channelInterestService'

export default function NotifyMeButton({ channel, variant = 'outline', size = 'sm', className = '' }: {
  channel: InterestFeature
  variant?: 'main' | 'outline'
  size?: 'sm' | 'md'
  className?: string
}) {
  const uid = useAuthStore((s) => s.firebaseUser?.uid ?? null)
  const [sending, setSending] = useState(false)
  const [done, setDone] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const lostKey = useRef<string | null>(null)

  const go = async () => {
    if (sending || done) return
    setError(null)
    if (!uid) {
      setError(COPY.signInAgain)
      return
    }
    setSending(true)
    const key = lostKey.current ?? newIdempotencyKey()
    const out = await notifyWhenReady(uid, channel, key)
    setSending(false)
    if (out.ok) {
      lostKey.current = null
      setDone(true)
    } else {
      lostKey.current = out.code === 'error' ? key : null
      setError(out.message)
    }
  }

  if (done) {
    return (
      <p role="status" className={`flex min-h-[46px] items-center gap-2.5 font-sans text-[15px] leading-5 text-ink ${className}`}>
        <CheckCircle2 aria-hidden="true" className="h-[22px] w-[22px] shrink-0 text-secondary" strokeWidth={2} />
        <span>{COPY.notifyMeDone}</span>
      </p>
    )
  }
  return (
    <div className={className}>
      <Button variant={variant} size={size} className="w-full" isLoading={sending} onClick={go}>{COPY.notifyMe}</Button>
      {error && <p role="alert" className="mt-2 font-sans text-[14.5px] leading-5 text-error-strong">{error}</p>}
    </div>
  )
}
