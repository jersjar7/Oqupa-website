// GAP-03 (D17, w-pubresume) — «Tienes un borrador»: the draft's cover, its
// name and step, SEGUIR DONDE QUEDÉ or «Empezar otra». A sheet on a phone,
// as the app's x-pubresume; a centred window on a computer.
import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import Modal from '@/app/components/ui/Modal'
import { Button } from '@/app/components/ui'
import { useListingFormStore } from '@/stores/listingFormStore'
import { useCoverUrl } from './PasoFotos'
import { STEP_COUNT } from './wizardModel'
import { PUBLICAR_PATH, draftSummary, markDraftAnswered, usePublishResumeStore, type DraftSummary } from './publishDoor'

export function DraftResumeDialog({
  open,
  summary,
  coverUrl,
  onResume,
  onStartOver,
  onClose,
}: {
  open: boolean
  summary: DraftSummary
  coverUrl: string | undefined
  onResume: () => void
  onStartOver: () => void
  onClose: () => void
}) {
  return (
    <Modal isOpen={open} onClose={onClose} title="Tienes un borrador" placement="sheet" dataAttributes={{ 'data-window': 'draft-resume' }}>
      <div className="flex items-center gap-3.5 rounded-xl bg-white p-3 inset-ring-[1px] inset-ring-border">
        <div
          aria-hidden="true"
          className="size-[72px] shrink-0 rounded-xl bg-surface-strong bg-cover bg-center"
          style={coverUrl ? { backgroundImage: `url(${coverUrl})` } : undefined}
        />
        <div className="min-w-0 flex-1">
          <p className="truncate font-sans text-base font-medium text-ink">{summary.title}</p>
          <p className="font-sans text-[15px] text-ink-secondary">{summary.line}</p>
          <div aria-hidden="true" className="mt-2 h-1.5 overflow-hidden rounded-[3px] bg-surface-strong">
            <span className="block h-full rounded-[3px] bg-secondary" style={{ width: `${(summary.step / STEP_COUNT) * 100}%` }} />
          </div>
        </div>
      </div>
      <Button variant="main" className="mt-5 w-full" onClick={onResume}>Seguir donde quedé</Button>
      <Button variant="ghost" className="mt-1.5 w-full text-base! font-medium! normal-case! tracking-normal!" onClick={onStartOver}>
        Empezar otra
      </Button>
    </Modal>
  )
}

/**
 * The question over the page PUBLICAR was pressed on (Layout). Either answer
 * opens Publicar; «Empezar otra» drops the draft first. The answer holds for
 * that draft inside Publicar, so it is not asked twice.
 */
export function PublishResumeHost() {
  const navigate = useNavigate()
  const { open, hide } = usePublishResumeStore()
  const state = useListingFormStore()
  const summary = draftSummary(state)
  const coverUrl = useCoverUrl(open ? state.data.photos : [])
  // The draft went meanwhile (published or dropped in another tab): nothing to ask.
  const gone = open && !summary
  useEffect(() => { if (gone) hide() }, [gone, hide])
  // Leaving the page it was asked over (e.g. Atrás out of the site's pages): asked no more.
  useEffect(() => () => usePublishResumeStore.getState().hide(), [])
  if (!open || !summary) return null

  function go(startOver: boolean) {
    hide()
    const store = useListingFormStore.getState()
    if (startOver) store.reset()
    markDraftAnswered(useListingFormStore.getState().publishId)
    navigate(PUBLICAR_PATH)
  }

  return (
    <DraftResumeDialog
      open
      summary={summary}
      coverUrl={coverUrl}
      onResume={() => go(false)}
      onStartOver={() => go(true)}
      onClose={hide}
    />
  )
}
