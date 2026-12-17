// LST-04 — the owner's written authorisation, on the Precio step, for someone
// publishing a house that is not hers (concept web w2 `w-pub4-agent`). Shown
// only when needsAuthorisation() says so; PUBLICAR waits for the tick.
// "Pedir la autorización al dueño" needs a server that does not exist yet
// (nothing sends the request to the owner): left out on both wizards.
import { useId, useRef, useState, type ChangeEvent } from 'react'
import { Paperclip, FileText, X } from 'lucide-react'
import { Checkbox } from '@/app/components/ui'
import { FOCUS_RING } from '@/app/components/ui/states'
import {
  AUTHORISATION_ACCEPT,
  AUTHORISATION_WORDS as W,
  authorisationFileProblem,
} from '../authorisation/listingAuthorisation'

interface Props {
  ticked: boolean
  onTick: (next: boolean) => void
  file: File | null
  onFile: (file: File | null) => void
  /** While publishing, the copy cannot be changed. */
  locked?: boolean
}

export default function WizardAuthorisation({ ticked, onTick, file, onFile, locked = false }: Props) {
  const input = useRef<HTMLInputElement>(null)
  const [problem, setProblem] = useState(false)
  const problemId = useId()

  function chosen(e: ChangeEvent<HTMLInputElement>) {
    const picked = e.target.files?.[0] ?? null
    // The same file can be picked again after "Quitar".
    e.target.value = ''
    if (!picked) return
    if (authorisationFileProblem(picked)) {
      setProblem(true)
      return
    }
    setProblem(false)
    onFile(picked)
  }

  return (
    <section aria-label="Autorización del dueño" className="rounded-card bg-white p-5 shadow-card inset-ring-1 inset-ring-border/70">
      <Checkbox label={W.tick} checked={ticked} onChange={onTick} />
      <div className="pl-[38px]">
        <p className="font-sans text-sm text-ink-secondary">{W.under}</p>

        <input
          ref={input}
          type="file"
          accept={AUTHORISATION_ACCEPT}
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          data-testid="authorisation-file"
          onChange={chosen}
        />
        {file ? (
          <div className="mt-2 flex min-w-0 items-center gap-2">
            <FileText aria-hidden="true" className="h-[18px] w-[18px] flex-none text-secondary" strokeWidth={2} />
            <span className="min-w-0 flex-1 truncate font-sans text-[15px] text-ink" title={file.name}>{file.name}</span>
            <button
              type="button"
              disabled={locked}
              onClick={() => onFile(null)}
              className={`ml-2 inline-flex min-h-[44px] flex-none items-center gap-1 rounded-full px-3 font-sans text-sm font-medium text-secondary hover:text-secondary-hover disabled:pointer-events-none disabled:text-ink-tertiary ${FOCUS_RING}`}
            >
              <X aria-hidden="true" className="h-4 w-4" strokeWidth={2.2} />
              {W.remove}
            </button>
          </div>
        ) : (
          <button
            type="button"
            disabled={locked}
            onClick={() => input.current?.click()}
            aria-describedby={problem ? problemId : undefined}
            className={`-ml-2 mt-2 inline-flex min-h-[44px] items-center gap-2 rounded-full px-2 font-sans text-[15px] font-medium text-secondary hover:text-secondary-hover disabled:pointer-events-none disabled:text-ink-tertiary ${FOCUS_RING}`}
          >
            <Paperclip aria-hidden="true" className="h-[17px] w-[17px] flex-none" strokeWidth={2} />
            <span>
              {W.attach} <span className="font-normal text-ink-secondary">{W.optional}</span>
            </span>
          </button>
        )}
        {problem && (
          <p id={problemId} role="alert" className="mt-2 font-sans text-sm text-error">{W.badFile}</p>
        )}
      </div>
    </section>
  )
}
