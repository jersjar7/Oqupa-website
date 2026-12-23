// ASI-18 (J46) — «¿Quitar la asistente?». The date she keeps answering until and the plan's new price are the server's own
// preview of the removal (nothing is added up here); removing is one request. Her conversations and visits stay saved.
import { useEffect, useRef, useState } from 'react'
import { Button } from '@/app/components/ui'
import DialogActions from '@/app/components/ui/DialogActions'
import ErrorLine from '@/app/components/ui/ErrorLine'
import Modal from '@/app/components/ui/Modal'
import { shortDate } from '@/app/features/negocioAsistente/dates'
import { asistenteRefusal } from '@/app/features/negocioAsistente/messages'
import { usdText } from '@/app/features/negocioActivar/price'
import { newAsistenteRequestId, previewAsistente, setAsistente } from '../asistenteAllocationService'

interface Props {
  inmId: string
  /** The asesores who hold her now. */
  uids: string[]
  soles: (cents: number) => string | null
  onClose: () => void
  onDone: () => void
}

type Preview = { state: 'loading' } | { state: 'ok'; endsAt: number | null; monthlyCents: number } | { state: 'refused'; message: string }

export default function RemoveAsistenteDialog({ inmId, uids, soles, onClose, onDone }: Props) {
  const [preview, setPreview] = useState<Preview>({ state: 'loading' })
  const [working, setWorking] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  const busy = useRef(false)
  const requestId = useRef<string | null>(null)

  useEffect(() => {
    let live = true
    void previewAsistente({ inmId, remove: uids }).then((out) => {
      if (!live) return
      setPreview(out.ok ? { state: 'ok', endsAt: out.data.endsAt, monthlyCents: out.data.monthlyCents } : { state: 'refused', message: asistenteRefusal(out.reason) })
    })
    return () => { live = false }
  }, [inmId, uids])

  const remove = async () => {
    if (busy.current || preview.state !== 'ok') return
    busy.current = true
    setWorking(true)
    setFailure(null)
    requestId.current ??= newAsistenteRequestId()
    const out = await setAsistente({ inmId, remove: uids, requestId: requestId.current })
    busy.current = false
    setWorking(false)
    if (out.ok) { onDone(); return }
    if (out.reason !== 'error') requestId.current = null
    setFailure(asistenteRefusal(out.reason))
  }

  const ok = preview.state === 'ok' ? preview : null
  const until = ok?.endsAt ? shortDate(ok.endsAt) : null
  return (
    <Modal isOpen onClose={() => { if (!working) onClose() }} title="¿Quitar la asistente?" hideClose>
      <div className="mt-3 font-sans text-sm text-ink">
        {preview.state === 'loading' && <p role="status" className="text-ink-secondary">Calculando…</p>}
        {preview.state === 'refused' && <ErrorLine>{preview.message}</ErrorLine>}
        {ok && (
          <>
            <p>
              Las asistentes siguen respondiendo{until ? ` hasta el ${until}` : ' hasta el final del mes pagado'}. Desde ese día, los mensajes llegan a cada asesor como antes y pagas{' '}
              <span className="whitespace-nowrap">{usdText(ok.monthlyCents)} al mes{soles(ok.monthlyCents) ? ` (${soles(ok.monthlyCents)})` : ''}.</span>
            </p>
            <p className="mt-2 text-xs text-ink-secondary">Tus conversaciones y visitas se quedan guardadas.</p>
          </>
        )}
        {failure && <ErrorLine className="mt-3">{failure}</ErrorLine>}
        <DialogActions>
          <Button variant="text" onClick={onClose} disabled={working}>Mantener la asistente</Button>
          <Button variant="danger" isLoading={working} disabled={!ok} onClick={() => { void remove() }}>Quitar la asistente</Button>
        </DialogActions>
      </div>
    </Modal>
  )
}
