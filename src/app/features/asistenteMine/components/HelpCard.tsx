// ASI-12 — «Cómo te ayudo»: the same rows as the phone's Tu asistente (AS-09,
// ASI-03), each changed here or by telling her in the app's chat. Se presenta
// como, Horas de silencio and Resumen de la mañana open a choice; the
// follow-up is a switch; Horario de visitas opens the hours page (ASI-02).
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { Switch } from '@/app/components/ui'
import { FOCUS_RING } from '@/app/components/ui/states'
import type { AsistenteSettings } from '@/app/features/asistenteSetup/setupService'
import { COPY, introduceLabel, quietLine, reportLine } from '../mineWords'

export type HelpRow = 'introduce' | 'quiet' | 'report'

const ROW = `flex min-h-[60px] w-full items-center gap-3 px-5 py-3 text-left transition-colors hover:bg-surface-muted ${FOCUS_RING}`

function Row({ title, value }: { title: string; value: string }) {
  return (
    <>
      <span className="min-w-0 flex-1">
        <span className="block font-sans text-[15px] leading-5 text-ink-secondary">{title}</span>
        <span className="block font-sans text-base font-medium leading-6 text-ink">{value}</span>
      </span>
      <ChevronRight className="h-5 w-5 shrink-0 text-ink-tertiary" strokeWidth={2} aria-hidden="true" />
    </>
  )
}

function Item({ children }: { children: ReactNode }) {
  return <li className="border-t border-border first:border-t-0">{children}</li>
}

export default function HelpCard({ settings, hours, onOpen, onFollow }: {
  settings: AsistenteSettings
  /** «Lun · Sáb», or null when the agenda is not offered to him (the row is left out). */
  hours: string | null
  onOpen: (row: HelpRow) => void
  onFollow: (next: boolean) => Promise<void>
}) {
  return (
    <section data-testid="asistente-help" aria-labelledby="asistente-help-title" className="overflow-hidden rounded-card bg-white shadow-card">
      <h2 id="asistente-help-title" className="px-5 pb-1 pt-4 font-sans text-sm font-medium uppercase tracking-[0.6px] text-ink-secondary">{COPY.howIHelp}</h2>
      <ul>
        <Item>
          <button type="button" className={ROW} onClick={() => onOpen('introduce')}>
            <Row title={COPY.rowIntroduce} value={introduceLabel(settings.introduceAs)} />
          </button>
        </Item>
        <Item>
          <button type="button" className={ROW} onClick={() => onOpen('quiet')}>
            <Row title={COPY.rowQuiet} value={quietLine(settings.quietHours)} />
          </button>
        </Item>
        <Item>
          <button type="button" className={ROW} onClick={() => onOpen('report')}>
            <Row title={COPY.rowReport} value={reportLine(settings.morningReport)} />
          </button>
        </Item>
        <Item>
          <div className="px-3 py-2">
            <Switch label={COPY.rowFollow} checked={settings.followUp === true} onChange={onFollow} />
          </div>
        </Item>
        {hours !== null && (
          <Item>
            <Link to="/app/visitas/horario" className={ROW}>
              <Row title={COPY.rowHours} value={hours} />
            </Link>
          </Item>
        )}
      </ul>
      <p className="border-t border-border px-5 py-3.5 font-sans text-[15px] leading-5 text-ink-secondary">{COPY.chatHint}</p>
    </section>
  )
}
