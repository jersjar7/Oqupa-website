// ASI-12 — the two small windows of Mi asistente: Pausar (board ai-pause:
// 1 hora, 3 horas, mañana, el lunes, then one button that says which) and a
// choice for one row of Cómo te ayudo (the app's chip sheet: a tap saves).
import { useState } from 'react'
import { Pause } from 'lucide-react'
import { Button, ChoiceGroup, FilterChip, Modal } from '@/app/components/ui'
import { COPY, PAUSE_CHOICES, pauseButton, type PauseChoice } from '../mineWords'

export function PauseDialog({ open, busy, onClose, onPause }: {
  open: boolean
  busy: boolean
  onClose: () => void
  onPause: (c: PauseChoice) => void
}) {
  const [choice, setChoice] = useState<PauseChoice>('hour')
  // Each time it opens it starts at 1 hora, as the app's sheet (hostile review r1).
  const [wasOpen, setWasOpen] = useState(open)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) setChoice('hour')
  }
  return (
    <Modal isOpen={open} onClose={onClose} title={COPY.pauseTitle} placement="sheet">
      <p className="font-sans text-base leading-6 text-ink-secondary">{COPY.pauseLine}</p>
      <ChoiceGroup className="mt-4 [&>*]:max-w-none" label={COPY.pauseTitle} options={PAUSE_CHOICES} value={choice} onChange={setChoice} />
      <Button variant="main" className="mt-4 h-[52px] w-full" onClick={() => onPause(choice)} disabled={busy} aria-busy={busy || undefined}>
        <Pause className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
        {pauseButton(choice)}
      </Button>
    </Modal>
  )
}

export interface Option<T> { value: T; label: string }

export function ChoiceDialog<T>({ open, title, options, current, busy, onClose, onChoose }: {
  open: boolean
  title: string
  options: Option<T>[]
  current: T | undefined
  busy: boolean
  onClose: () => void
  onChoose: (v: T) => void
}) {
  return (
    <Modal isOpen={open} onClose={onClose} title={title} placement="sheet">
      <div className="mt-2 flex flex-wrap gap-2 pb-1">
        {options.map((o) => (
          <FilterChip key={o.label} selected={o.value === current} onToggle={() => { if (!busy) onChoose(o.value) }}>
            {o.label}
          </FilterChip>
        ))}
      </div>
    </Modal>
  )
}
