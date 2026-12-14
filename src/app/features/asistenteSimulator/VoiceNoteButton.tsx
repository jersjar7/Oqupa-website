// AS-07 — a voice note for the simulator: record with the microphone (stops by
// itself at two minutes) or upload an audio file. The audio goes to the
// server as base64 and is never kept on the page after it is sent; the server
// measures it again and refuses what is too long.
import { useEffect, useRef, useState } from 'react'
import { Button } from '@/app/components/ui'

export const VOICE_MAX_SECONDS = 120

export const COPY = {
  record: (who: string) => `Grabar nota de voz ${who}`,
  recordShort: 'Grabar nota de voz',
  upload: (who: string) => `Subir un audio ${who}`,
  uploadShort: 'Subir un audio',
  recording: (s: number) => `Grabando ${clock(s)} de 2:00`,
  stop: 'Detener y enviar',
  cancel: 'Cancelar',
  sending: 'Convirtiendo la nota de voz en texto…',
  badge: (s: number) => `Nota de voz · ${clock(s)}`,
  retry: 'Reintentar',
  errors: {
    tooBig: 'Ese audio pesa más de 2 MB.',
    // AS-07b: the server could not read the file (its format, or a damaged file).
    unreadable: 'No pudimos leer ese audio. Usa una nota de voz en OGG, WebM o M4A.',
    unusable: 'No pudimos usar ese audio. Vuelve a intentarlo.',
    // AS-07b: M4A waits behind its own server switch until a server-side check can see packed frames.
    m4aOff: 'Los audios M4A todavía no están activados. Graba la nota aquí o súbela en OGG o WebM.',
    limit: 'Se llegó al límite de notas de voz de hoy.',
    vendor: 'No pudimos convertir la nota de voz. Vuelve a intentarlo.',
    off: 'Las notas de voz están apagadas.',
    tooLong: 'La nota de voz es muy larga: hasta 2 minutos.',
    silent: 'No se escuchó nada en la nota de voz.',
    chatLimit: 'Este chat llegó al límite de notas de voz de hoy.',
    inFlight: 'Esa nota de voz ya se está enviando.',
    mic: 'No pudimos usar el micrófono. Revisa el permiso del navegador o sube un audio.',
  },
}

/** "0:42" */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.round(seconds))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/** Base64 of a Blob, without the data-URL prefix. */
export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => {
      const s = String(r.result ?? '')
      resolve(s.slice(s.indexOf(',') + 1))
    }
    r.onerror = () => reject(r.error)
    r.readAsDataURL(blob)
  })
}

// Recording: Opus only (what WhatsApp uses; Chrome and Safari 18.4+ record
// it). Uploads may also be AAC in an .m4a (iPhone voice memos): the server
// rebuilds both (AS-07b); fragmented MP4 from older Safari is still refused.
const TYPES = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus']

function recorderType(): string | null {
  const MR = typeof window !== 'undefined' ? (window as unknown as { MediaRecorder?: typeof MediaRecorder }).MediaRecorder : undefined
  if (!MR || typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) return null
  return TYPES.find((t) => MR.isTypeSupported?.(t)) ?? null
}

interface Props {
  /** Who the note is from, read by screen readers: "del comprador" / "del asesor". */
  who: string
  maxBytes: number
  /** Sends the note; returns an error line, or null when it went through. */
  onAudio: (base64: string) => Promise<string | null>
  disabled?: boolean
}

export function VoiceNoteButton({ who, maxBytes, onAudio, disabled }: Props) {
  const [seconds, setSeconds] = useState<number | null>(null)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // The last note that failed, kept only to offer REINTENTAR with the same audio.
  const [failed, setFailed] = useState<string | null>(null)
  const rec = useRef<MediaRecorder | null>(null)
  const chunks = useRef<Blob[]>([])
  const cancelled = useRef(false)
  const stream = useRef<{ getTracks: () => { stop: () => void }[] } | null>(null)
  const tick = useRef<number | null>(null)
  const cap = useRef<number | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const canRecord = recorderType() !== null

  function release() {
    if (tick.current !== null) window.clearInterval(tick.current)
    tick.current = null
    if (cap.current !== null) window.clearTimeout(cap.current)
    cap.current = null
    stream.current?.getTracks().forEach((t) => t.stop())
    stream.current = null
    rec.current = null
    setSeconds(null)
  }

  useEffect(() => () => {
    cancelled.current = true
    if (rec.current && rec.current.state !== 'inactive') rec.current.stop()
    release()
  }, [])

  async function sendBase64(audio: string) {
    setError(null)
    setSending(true)
    try {
      const msg = await onAudio(audio)
      setError(msg)
      setFailed(msg ? audio : null)
    } finally {
      setSending(false)
    }
  }

  async function send(blob: Blob) {
    setError(null)
    setFailed(null)
    if (blob.size > maxBytes) { setError(COPY.errors.tooBig); return }
    if (blob.size === 0) { setError(COPY.errors.unusable); return }
    await sendBase64(await blobToBase64(blob))
  }

  async function start() {
    const type = recorderType()
    if (!type || seconds !== null) return
    setError(null)
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: true })
      stream.current = s
      const r = new MediaRecorder(s, { mimeType: type, audioBitsPerSecond: 32000 })
      chunks.current = []
      cancelled.current = false
      r.ondataavailable = (e) => { if (e.data && e.data.size) chunks.current.push(e.data) }
      r.onstop = () => {
        const blob = new Blob(chunks.current, { type: r.mimeType || type })
        chunks.current = []
        release()
        if (!cancelled.current) void send(blob)
      }
      rec.current = r
      r.start()
      // A hard stop that does not depend on the clock tick, which browsers slow down in a
      // background tab (review round 4). 2 s under the server's limit.
      cap.current = window.setTimeout(() => {
        if (rec.current?.state === 'recording') rec.current.stop()
      }, (VOICE_MAX_SECONDS - 2) * 1000)
      const began = Date.now()
      setSeconds(0)
      tick.current = window.setInterval(() => {
        const s2 = (Date.now() - began) / 1000
        setSeconds(s2)
        // Stops by itself at two minutes: the server refuses longer notes.
        if (s2 >= VOICE_MAX_SECONDS - 0.5 && rec.current?.state === 'recording') rec.current.stop()
      }, 250)
    } catch {
      release()
      setError(COPY.errors.mic)
    }
  }

  function stop(cancel: boolean) {
    cancelled.current = cancel
    if (rec.current && rec.current.state !== 'inactive') rec.current.stop()
    else release()
  }

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (f) await send(f)
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        {seconds === null ? (
          <>
            {canRecord && (
              <Button type="button" variant="outline" size="sm" aria-label={COPY.record(who)} disabled={disabled || sending} onClick={start}>
                {COPY.recordShort}
              </Button>
            )}
            <label className={`inline-flex cursor-pointer items-center font-sans text-sm font-bold uppercase tracking-[1px] text-secondary underline ${disabled || sending ? 'pointer-events-none opacity-50' : ''}`}>
              {COPY.uploadShort}
              <input
                ref={fileRef}
                type="file"
                accept="audio/ogg,audio/webm,audio/mp4,audio/x-m4a,.ogg,.opus,.webm,.m4a"
                aria-label={COPY.upload(who)}
                className="sr-only"
                disabled={disabled || sending}
                onChange={onFile}
              />
            </label>
          </>
        ) : (
          <>
            <span className="font-sans text-base text-ink" aria-live="polite">{COPY.recording(seconds)}</span>
            <Button type="button" variant="main" size="sm" onClick={() => stop(false)}>{COPY.stop}</Button>
            <Button type="button" variant="outline" size="sm" onClick={() => stop(true)}>{COPY.cancel}</Button>
          </>
        )}
      </div>
      {sending && <p className="font-sans text-small text-ink-tertiary" aria-live="polite">{COPY.sending}</p>}
      {error && (
        <div className="flex flex-wrap items-center gap-2">
          <p role="alert" className="font-sans text-small text-error-strong">{error}</p>
          {failed && !sending && (
            <Button type="button" variant="outline" size="sm" onClick={() => sendBase64(failed)}>{COPY.retry}</Button>
          )}
        </div>
      )}
    </div>
  )
}
