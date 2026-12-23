import { useId, useState } from 'react'
import { Mail } from 'lucide-react'
import { Button, ChoiceGroup, DialogActions, Modal, TextField } from '@/app/components/ui'
import { FIELD_FOCUS } from '@/app/components/ui/states'
import {
  askedMessage, LIMITS, normalizeRepInitials, rejectedMessage, REJECT_REASONS, within, cleanLength,
  type AskDoc, type Message, type RejectReason,
} from './rucWords'

/**
 * PUB-29 — «Pedir un documento» (concept M4) and «Rechazar» (concept M5):
 * each choice shows, before anything is sent, the exact message the person
 * receives (the server's email, spec 18 §6).
 */

/** «Lo que recibe Gabriela»: the email, as she will read it. */
export function MessagePreview({ who, message, tone = 'cream' }: { who: string; message: Message; tone?: 'cream' | 'red' }) {
  return (
    <div>
      <p className="font-sans text-sm font-medium uppercase tracking-[0.6px] text-ink-secondary">Lo que recibe {who}</p>
      <div className={`mt-2 rounded-[14px] px-4 py-3 text-[14.5px] leading-[21px] text-ink inset-ring-1 ${tone === 'red' ? 'bg-red-soft/50 inset-ring-error/30' : 'bg-cream inset-ring-border'}`}>
        <p className="flex items-center gap-1.5 font-serif text-[13px] font-light italic text-ink-secondary">
          <Mail aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={2.2} />Correo
        </p>
        <p className="mt-1 font-medium">{message.subject}</p>
        {message.body.map((line, i) => line
          ? <p key={i} className="mt-1.5">{line}</p>
          : <p key={i} className="mt-1.5 font-serif text-[14px] font-light italic text-ink-tertiary">Tu motivo aparece aquí, tal como lo escribas.</p>)}
        {message.button && (
          <p className="mt-2 font-sans text-[12px] font-bold uppercase tracking-[1px] text-green-d">Botón: {message.button}</p>
        )}
      </div>
    </div>
  )
}

export function AskDialog({ open, onClose, name, who, emailVerified, busy, onSend }: {
  open: boolean; onClose: () => void; name: string; who: string; emailVerified: boolean; busy: boolean
  onSend: (doc: AskDoc, docLabel: string) => void
}) {
  const [doc, setDoc] = useState<AskDoc>('vigencia_poder')
  const [label, setLabel] = useState('')
  const labelOk = doc === 'vigencia_poder' || within(label, LIMITS.docLabel)
  const reason = !emailVerified
    ? 'Su correo no está verificado: el enlace no le llegaría.'
    : !labelOk ? 'Escribe qué documento falta (de 3 a 80 caracteres).' : undefined
  return (
    <Modal isOpen={open} onClose={onClose} title="Pedir un documento" size="lg">
      <ChoiceGroup<AskDoc>
        label="¿Qué falta?"
        wide
        value={doc}
        onChange={setDoc}
        options={[
          { value: 'vigencia_poder', title: 'Vigencia de poder de SUNARP', description: 'Cuando su cargo no aparece en SUNAT o es reciente.' },
          { value: 'other', title: 'Otro documento', description: 'Escribes cuál.' },
        ]}
      />
      {doc === 'other' && (
        <div className="mt-3">
          <TextField label="Qué documento falta" value={label} maxLength={LIMITS.docLabel[1]} onChange={(e) => setLabel(e.target.value)}
            placeholder="Copia literal de la partida registral" />
        </div>
      )}
      <div className="mt-4">
        <MessagePreview who={who} message={askedMessage(name, doc, label)} />
      </div>
      <p className="mt-3 text-[14px] leading-5 text-ink-secondary">
        Le llega por correo, con el botón SUBIR DOCUMENTO. El plazo de 1 día se detiene hasta que lo suba.
      </p>
      <DialogActions>
        <Button variant="ghost" onClick={onClose}>Cancelar</Button>
        <Button variant="main" isLoading={busy} disabled={!!reason} reason={reason} onClick={() => onSend(doc, label)}>Enviar</Button>
      </DialogActions>
    </Modal>
  )
}

export function RejectDialog({ open, onClose, name, who, initial, busy, onReject }: {
  open: boolean; onClose: () => void; name: string; who: string; initial: RejectReason; busy: boolean
  onReject: (reason: RejectReason, text: string, initials?: string) => void
}) {
  const [reason, setReason] = useState<RejectReason>(initial)
  const [text, setText] = useState('')
  const [initials, setInitials] = useState('')
  const id = useId()
  const rep = normalizeRepInitials(initials)
  const textOk = reason === 'other' ? within(text, LIMITS.reasonText) : reason === 'not_representative' ? !!rep : true
  const n = cleanLength(text)
  return (
    <Modal isOpen={open} onClose={onClose} title="Rechazar" size="lg">
      <ChoiceGroup<RejectReason> label="Motivo" wide value={reason} onChange={setReason} options={REJECT_REASONS} />
      {reason === 'not_representative' && (
        <div className="mt-3">
          <TextField label="Iniciales de quien figura en SUNAT" value={initials} maxLength={12} onChange={(e) => setInitials(e.target.value)}
            placeholder="R. Z."
            error={initials.trim() && !rep ? 'Escribe solo las iniciales, por ejemplo R. Z.' : undefined} />
          <p className="mt-1.5 text-[13px] text-ink-secondary">Solo las iniciales, nunca el nombre completo. Es lo que ve la titular en su correo.</p>
        </div>
      )}
      {reason === 'other' && (
        <div className="mt-3 flex flex-col gap-1.5">
          <label htmlFor={id} className="font-sans text-sm font-medium uppercase tracking-[0.6px] text-ink-secondary">El motivo, en una frase</label>
          <textarea
            id={id}
            value={text}
            rows={3}
            maxLength={LIMITS.reasonText[1] + 40}
            onChange={(e) => setText(e.target.value)}
            placeholder="La vigencia de poder que enviaste está vencida."
            className={`w-full resize-y rounded-chip bg-white px-3.5 py-3 font-sans text-base text-ink outline-none inset-ring-1 inset-ring-separator placeholder:text-ink-tertiary ${FIELD_FOCUS}`}
          />
          <span className={`text-[13px] ${n > LIMITS.reasonText[1] ? 'text-error-strong' : 'text-ink-secondary'}`}>
            Lo lee tal como lo escribes. De 10 a 300 caracteres · {n}/300
          </span>
        </div>
      )}
      <div className="mt-4">
        <MessagePreview who={who} message={rejectedMessage(name, reason, text, initials)} />
      </div>
      <p className="mt-3 text-[14px] leading-5 text-ink-secondary">Nada más de su cuenta cambia: la inmobiliaria sigue funcionando, sin la insignia.</p>
      <DialogActions>
        <Button variant="ghost" onClick={onClose}>Cancelar</Button>
        <Button variant="destructive" isLoading={busy} disabled={!textOk} reason={textOk ? undefined : reason === 'other' ? 'Escribe el motivo (de 10 a 300 caracteres).' : 'Escribe las iniciales de quien figura en SUNAT.'} onClick={() => onReject(reason, text, rep ?? undefined)}>
          Rechazar y avisar
        </Button>
      </DialogActions>
    </Modal>
  )
}
