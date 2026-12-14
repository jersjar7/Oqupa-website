// ASI-11 step 4 — «Para ayudarte mejor»: her three questions (the app's
// words), each answered with one tap and read back in her voice under it, as
// the app reads each answer back. The page's SIGUIENTE saves the three in one
// save, as the app does.
import type { ReactNode } from 'react'
import { FilterChip } from '@/app/components/ui'
import type { QuietHours } from '../setupService'
import {
  COPY, QUIET_CHOICES, REPORT_CHOICES, followSaid, learnHello, quietChoice, quietSaid, reportChoice, reportSaid,
} from '../setupWords'
import { HerMark, Heading } from './parts'

/** Undefined: not answered yet. */
export interface PrefsAnswers {
  quiet: QuietHours | null | undefined
  report: string | null | undefined
  follow: boolean | undefined
}

export const allAnswered = (a: PrefsAnswers): boolean => a.quiet !== undefined && a.report !== undefined && a.follow !== undefined

const sameQuiet = (a: QuietHours | null | undefined, b: QuietHours | null) =>
  a === undefined ? false : a === null || b === null ? a === b : a.start === b.start && a.end === b.end

function Question({ text, said, children }: { text: string; said: string | null; children: ReactNode }) {
  return (
    <div className="flex gap-3 border-b border-border py-5 first:pt-0 last:border-b-0 last:pb-0">
      <HerMark size={34} />
      <div className="min-w-0 flex-1">
        <p className="font-sans text-base font-medium leading-6 text-ink">{text}</p>
        <div role="group" aria-label={text} className="mt-3 flex flex-wrap gap-2">{children}</div>
        {said && <p role="status" className="mt-3 font-sans text-[15px] leading-5 text-secondary">{said}</p>}
      </div>
    </div>
  )
}

export default function PrefsStep({ firstName, answers, onChange }: {
  firstName: string
  answers: PrefsAnswers
  onChange: (a: PrefsAnswers) => void
}) {
  return (
    <>
      <Heading>{COPY.prefsName}</Heading>
      <div className="mt-4 flex max-w-[680px] items-start gap-3">
        <p className="font-sans text-base leading-6 text-ink-secondary">{learnHello(firstName)}</p>
      </div>
      <div className="mt-5 max-w-[680px] rounded-2xl border border-border bg-white p-5 shadow-light sm:p-6">
        <Question text={COPY.quietQuestion} said={answers.quiet === undefined ? null : quietSaid(answers.quiet)}>
          {QUIET_CHOICES.map((q) => (
            <FilterChip key={quietChoice(q)} selected={sameQuiet(answers.quiet, q)} onToggle={() => onChange({ ...answers, quiet: q })}>
              {quietChoice(q)}
            </FilterChip>
          ))}
        </Question>
        <Question text={COPY.reportQuestion} said={answers.report === undefined ? null : reportSaid(answers.report)}>
          {REPORT_CHOICES.map((t) => (
            <FilterChip key={reportChoice(t)} selected={answers.report !== undefined && answers.report === t} onToggle={() => onChange({ ...answers, report: t })}>
              {reportChoice(t)}
            </FilterChip>
          ))}
        </Question>
        <Question text={COPY.followQuestion} said={answers.follow === undefined ? null : followSaid(answers.follow)}>
          {[true, false].map((on) => (
            <FilterChip key={String(on)} selected={answers.follow === on} onToggle={() => onChange({ ...answers, follow: on })}>
              {on ? COPY.yes : COPY.no}
            </FilterChip>
          ))}
        </Question>
      </div>
      <p className="mt-3 font-sans text-[15px] leading-5 text-ink-secondary">{COPY.prefsNote}</p>
    </>
  )
}
