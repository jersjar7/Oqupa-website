// DISC-12 — the Escríbenos window (concept w-x-helpcontact): tema, tu
// mensaje, your address when we do not have one, up to 3 photos. Sends
// through DISC-08s's door; the reply goes by email, from the team's inbox.
import { useEffect, useId, useRef, useState } from 'react'
import { AlertCircle, Check, Paperclip, X } from 'lucide-react'
import { Button, DialogActions, FilterChip, Modal, TextField } from '@/app/components/ui'
import { FIELD_FOCUS, FOCUS_RING } from '@/app/components/ui/states'
import { CONTACT_TOPICS, MAX_PHOTOS, MESSAGE_MAX, WORDS, isPlainEmail, photoProblem } from './helpModel'
import { newRequestId, sendSupportMessage, uploadPhotos } from './supportService'

const LABEL = 'font-sans text-sm font-medium uppercase tracking-[0.6px] text-ink-secondary'

function ErrorLine({ id, children }: { id?: string; children: string }) {
  return (
    <p id={id} role="alert" className="flex items-start gap-1.5 font-sans text-[14px] leading-[19px] text-error-strong">
      <AlertCircle aria-hidden="true" className="mt-px h-4 w-4 shrink-0 text-error" />
      <span>{children}</span>
    </p>
  )
}

interface Props {
  isOpen: boolean
  onClose: () => void
  /** The account's address: the reply goes there and the field is not asked. */
  accountEmail: string | null
  /** A topic chosen in advance (from the help topic being read). */
  initialTopic?: string | null
}

export default function ContactWindow({ isOpen, onClose, accountEmail, initialTopic = null }: Props) {
  const [topic, setTopic] = useState<string>(initialTopic ?? 'otro')
  const [message, setMessage] = useState('')
  const [email, setEmail] = useState('')
  const [photos, setPhotos] = useState<File[]>([])
  const [photoError, setPhotoError] = useState<string | null>(null)
  const [errors, setErrors] = useState<{ message?: string; email?: string }>({})
  const [refusal, setRefusal] = useState<string | null>(null)
  const [sending, setSending] = useState(false)
  const [sentTo, setSentTo] = useState<string | null>(null)
  // One id per message, so a retry is never sent twice; and the photos once
  // uploaded are not uploaded again on a retry.
  const requestId = useRef(newRequestId())
  const uploaded = useRef<{ files: File[]; keys: string[] } | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const messageRef = useRef<HTMLTextAreaElement>(null)
  const emailRef = useRef<HTMLInputElement>(null)
  const messageId = useId()

  useEffect(() => {
    if (!isOpen) return
    // A fresh window each time it opens.
    setTopic(initialTopic ?? 'otro')
    setMessage('')
    setEmail('')
    setPhotos([])
    setPhotoError(null)
    setErrors({})
    setRefusal(null)
    setSending(false)
    setSentTo(null)
    requestId.current = newRequestId()
    uploaded.current = null
  }, [isOpen, initialTopic])

  const needsEmail = !accountEmail

  const addPhotos = (list: FileList | null) => {
    if (!list) return
    let problem: string | null = null
    const next = [...photos]
    for (const f of Array.from(list)) {
      const p = photoProblem(f)
      if (p) { problem = p; continue }
      if (next.length >= MAX_PHOTOS) { problem = WORDS.photoCount; break }
      next.push(f)
    }
    setPhotos(next)
    setPhotoError(problem)
  }

  const send = async () => {
    const text = message.trim()
    const next: typeof errors = {}
    if (!text) next.message = WORDS.messageNeeded
    if (needsEmail) {
      if (!email.trim()) next.email = WORDS.emailNeeded
      else if (!isPlainEmail(email)) next.email = WORDS.emailInvalid
    }
    setErrors(next)
    setRefusal(null)
    if (next.message) { messageRef.current?.focus(); return }
    if (next.email) { emailRef.current?.focus(); return }

    setSending(true)
    let keys: string[] = []
    const same = uploaded.current && uploaded.current.files.length === photos.length
      && uploaded.current.files.every((f, i) => f === photos[i])
    if (same) {
      keys = uploaded.current!.keys
    } else if (photos.length) {
      const up = await uploadPhotos(photos)
      if (up.status !== 'ok') { setSending(false); setRefusal(up.message); return }
      keys = up.keys
      uploaded.current = { files: photos, keys }
    }
    const res = await sendSupportMessage({
      topic,
      message: text,
      ...(needsEmail ? { email } : {}),
      attachments: keys,
      requestId: requestId.current,
    })
    setSending(false)
    if (res.status === 'sent') {
      setSentTo(accountEmail ?? email.trim())
      return
    }
    if (res.code === 'email_needed' || res.code === 'email_invalid') {
      setErrors({ email: res.message })
      emailRef.current?.focus()
      return
    }
    if (res.code === 'message_needed' || res.code === 'message_too_long') {
      setErrors({ message: res.message })
      messageRef.current?.focus()
      return
    }
    // A photo the server refused must be chosen again.
    if (res.code === 'attachment_invalid') uploaded.current = null
    setRefusal(res.message)
  }

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={sentTo ? undefined : 'Escríbenos'} ariaLabel="Mensaje enviado" placement="sheet">
      {sentTo ? (
        <div className="flex flex-col items-start pb-1" data-testid="contact-sent">
          <span aria-hidden="true" className="flex size-14 items-center justify-center rounded-full bg-secondary">
            <Check className="h-7 w-7 text-white" strokeWidth={2.6} />
          </span>
          <h2 className="mt-4 font-serif text-[26px] font-normal leading-tight text-ink">Mensaje enviado</h2>
          <p className="mt-2 font-sans text-base leading-6 text-ink-secondary">
            Te respondemos por correo a <span className="break-all text-ink">{sentTo}</span>.
          </p>
          <DialogActions className="mt-6 w-full">
            <Button variant="main" onClick={onClose} className="flex-1">Cerrar</Button>
          </DialogActions>
        </div>
      ) : (
        <form
          noValidate
          onSubmit={(e) => { e.preventDefault(); if (!sending) void send() }}
          className="flex flex-col gap-4"
        >
          <fieldset className="flex flex-col gap-2">
            <legend className={`${LABEL} mb-2`}>Tema</legend>
            <div className="flex flex-wrap gap-2">
              {CONTACT_TOPICS.map((t) => (
                <FilterChip key={t.id} selected={topic === t.id} onToggle={() => setTopic(t.id)}>
                  {t.label}
                </FilterChip>
              ))}
            </div>
          </fieldset>

          <div className="flex flex-col gap-1.5">
            <label htmlFor={messageId} className={LABEL}>Tu mensaje</label>
            <div className={`rounded-chip bg-white px-3.5 py-3 transition-shadow ${errors.message ? 'inset-ring-2 inset-ring-error' : `inset-ring-1 inset-ring-separator hover:inset-ring-ink-tertiary ${FIELD_FOCUS}`}`}>
              <textarea
                ref={messageRef}
                id={messageId}
                rows={5}
                value={message}
                maxLength={MESSAGE_MAX}
                onChange={(e) => { setMessage(e.target.value); if (errors.message) setErrors((x) => ({ ...x, message: undefined })) }}
                aria-invalid={errors.message ? 'true' : undefined}
                aria-describedby={errors.message ? `${messageId}-error` : undefined}
                className="block w-full resize-y bg-transparent font-sans text-base leading-6 text-ink outline-none placeholder:text-ink-tertiary"
              />
            </div>
            {errors.message && <ErrorLine id={`${messageId}-error`}>{errors.message}</ErrorLine>}
          </div>

          {needsEmail && (
            <TextField
              ref={emailRef}
              label="Tu correo"
              type="email"
              autoComplete="email"
              inputMode="email"
              value={email}
              onChange={(e) => { setEmail(e.target.value); if (errors.email) setErrors((x) => ({ ...x, email: undefined })) }}
              error={errors.email ?? null}
              hint={errors.email ? undefined : 'Te respondemos a este correo.'}
            />
          )}

          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
              <button
                type="button"
                onClick={() => fileInput.current?.click()}
                disabled={photos.length >= MAX_PHOTOS}
                className={`-ml-1 inline-flex min-h-tap items-center gap-2 rounded-md px-1 font-sans text-[15px] font-medium text-secondary hover:text-green-d disabled:cursor-not-allowed disabled:text-ink-tertiary ${FOCUS_RING}`}
              >
                <Paperclip aria-hidden="true" className="h-[17px] w-[17px]" strokeWidth={2} />
                Adjuntar fotos
                <span className="font-normal text-ink-secondary">(opcional)</span>
              </button>
              {accountEmail && (
                <span className="min-w-0 font-sans text-[14px] leading-5 text-ink-secondary">
                  Te respondemos a <span className="break-all text-ink">{accountEmail}</span>
                </span>
              )}
            </div>
            <input
              ref={fileInput}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/heic"
              multiple
              hidden
              data-testid="contact-photos"
              onChange={(e) => { addPhotos(e.target.files); e.target.value = '' }}
            />
            {photos.length > 0 && (
              <ul className="flex flex-col gap-1.5">
                {photos.map((f, i) => (
                  <li key={`${f.name}-${i}`} className="flex min-h-11 items-center gap-2 rounded-[12px] bg-surface-muted pl-3 pr-1">
                    <span className="min-w-0 flex-1 truncate font-sans text-[15px] text-ink">{f.name}</span>
                    <button
                      type="button"
                      aria-label={`Quitar ${f.name}`}
                      onClick={() => { setPhotos(photos.filter((_, k) => k !== i)); setPhotoError(null) }}
                      className={`flex size-11 shrink-0 items-center justify-center rounded-full text-ink-secondary hover:bg-surface-strong hover:text-ink ${FOCUS_RING}`}
                    >
                      <X aria-hidden="true" className="h-[18px] w-[18px]" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {photoError && <ErrorLine>{photoError}</ErrorLine>}
          </div>

          {refusal && <ErrorLine>{refusal}</ErrorLine>}

          <DialogActions className="mt-2">
            <Button type="button" variant="outline" onClick={onClose} className="flex-1">Cancelar</Button>
            <Button type="submit" variant="main" isLoading={sending} className="flex-1">Enviar</Button>
          </DialogActions>
        </form>
      )}
    </Modal>
  )
}
