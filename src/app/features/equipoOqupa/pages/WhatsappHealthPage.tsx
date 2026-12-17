import { useCallback, useEffect, useRef, useState } from 'react'
import { MessageCircle } from 'lucide-react'
import { Avatar } from '@/app/components/ui'
import { useSetPageMeta } from '@/app/components/shell/pageMetaContext'
import { healthApi, type HealthList, type HealthRow } from '../whatsapp/healthApi'
import { altasWord, connectionWord, lastReplyWord, pausedUntil, usageOf, type ConnTone, type UsageTone } from '../whatsapp/healthWords'
import { stateOfError, type AreaState } from '../useOpsQueues'
import { Label, NoAccess, Panel, ServerError, SignInAgain, ToolsOff } from '../components/QueueStates'
import { AuditNote, TeamHomeTabs } from '../components/TeamHomeBits'

/**
 * PUB-32 — «WhatsApp de asesores · salud» (concept M17, w-ops-wa). One row per
 * asesor whose WhatsApp Business is linked to Oqupa or was unlinked: is it
 * connected (a disconnected number is red), days since his own last reply
 * (Meta unlinks a number after ~14 unused days), and la Asistente's messages
 * this month of the 950. «Altas esta semana: n de 10» is Meta's weekly limit
 * of new numbers. The WhatsApp area only; listWhatsappHealth checks it again
 * on the server and logs the opening. The reminders to the asesor go out by
 * themselves; this page is for what only the team can fix.
 */
export default function WhatsappHealthPage() {
  useSetPageMeta({ title: 'WhatsApp de asesores', subtitle: 'Conexión y mensajes del mes de cada asesor' })
  const [state, setState] = useState<{ status: 'ok'; data: HealthList } | Exclude<AreaState, { status: 'ok' }>>({ status: 'loading' })
  const seq = useRef(0)

  const load = useCallback(async () => {
    const run = (seq.current += 1)
    setState((s) => (s.status === 'ok' ? s : { status: 'loading' }))
    let next: typeof state
    try {
      next = { status: 'ok', data: await healthApi.list() }
    } catch (err) {
      next = stateOfError(err) as typeof state
    }
    if (run === seq.current) setState(next)
  }, [])

  useEffect(() => { void load() }, [load])

  if (state.status === 'denied') return <Page><Panel><NoAccess /></Panel></Page>
  if (state.status === 'off') return <Page><Panel><ToolsOff /></Panel></Page>
  if (state.status === 'signin') return <Page><Panel><SignInAgain /></Panel></Page>
  if (state.status === 'error') return <Page><Panel><ServerError onRetry={() => void load()} /></Panel></Page>

  const data = state.status === 'ok' ? state.data : null
  const rows = data?.rows ?? []
  const altas = altasWord(data?.summary)
  const s = data?.summary

  return (
    <Page altas={altas}>
      <Panel className="mb-4">
        <dl className="grid grid-cols-2 gap-x-4 gap-y-5 lg:grid-cols-4">
          <Stat label="Conectados" value={s ? `${s.connected} de ${s.total}` : '—'} />
          <Stat label="Por desconectarse" value={s ? String(s.atRisk) : '—'} />
          <Stat label="Cerca del tope (900 o más)" value={s ? String(s.nearCap) : '—'} />
          <Stat label="En pausa por el tope" value={s ? String(s.paused) : '—'} />
        </dl>
      </Panel>

      <Panel className="p-0! sm:p-0!">
        {!data ? (
          <ul aria-hidden="true" className="divide-y divide-border px-5">
            {[0, 1, 2].map((i) => (
              <li key={i} className="flex items-center gap-3 py-4">
                <span className="h-9 w-9 rounded-full bg-surface-strong" />
                <span className="h-4 flex-1 rounded bg-surface-muted" />
              </li>
            ))}
          </ul>
        ) : rows.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
            <span className="mb-1 inline-flex h-12 w-12 items-center justify-center rounded-full bg-surface-muted text-ink-secondary">
              <MessageCircle aria-hidden="true" className="h-6 w-6" strokeWidth={2} />
            </span>
            <h2 className="font-sans text-base font-medium text-ink">Sin asesores conectados</h2>
            <p className="max-w-[420px] text-[14.5px] leading-5 text-ink-secondary">Cuando un asesor conecte su WhatsApp Business, aparece aquí.</p>
          </div>
        ) : (
          <>
            {/* Computer: one table, as the concept draws it. */}
            <table className="hidden w-full table-fixed text-left lg:table">
              <caption className="sr-only">WhatsApp de cada asesor: los desconectados primero</caption>
              <thead>
                <tr className="border-b border-border">
                  {['Asesor', '¿Conectado?', 'Su última respuesta', 'Mensajes este mes'].map((h, i) => (
                    <th key={h} scope="col" className={`px-3 py-3 font-sans text-[12px] font-medium uppercase tracking-[0.6px] text-ink-secondary first:pl-5 last:pr-5 ${COL[i]}`}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rows.map((r) => (
                  <tr key={r.uid} className="align-middle">
                    <td className="py-3 pr-3 pl-5"><Who row={r} /></td>
                    <td className="px-3 py-3"><Connection row={r} /></td>
                    <td className="px-3 py-3 text-[14px] leading-5 text-ink">{lastReplyWord(r)}</td>
                    <td className="py-3 pr-5 pl-3"><Usage row={r} month={data.month} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
            {/* Phone and tablet: one card per asesor. */}
            <ul className="divide-y divide-border lg:hidden">
              {rows.map((r) => (
                <li key={r.uid} className="flex flex-col gap-2.5 px-4 py-4 sm:px-5">
                  <Who row={r} />
                  <div className="ml-[48px] flex flex-col items-start gap-1">
                    <Connection row={r} />
                    <p className="text-[14px] leading-5 text-ink-secondary">
                      <span className="sr-only">Su última respuesta: </span>{lastReplyWord(r)}
                    </p>
                  </div>
                  <div className="ml-[48px]"><Usage row={r} month={data.month} /></div>
                </li>
              ))}
            </ul>
          </>
        )}
        {data?.truncated && (
          <p className="border-t border-border px-5 py-3 text-sm text-ink-secondary">Hay más números de los que caben aquí: se muestran 500 conectados y 200 desconectados.</p>
        )}
      </Panel>

      <p className="mt-4 max-w-[720px] text-[14px] leading-5 text-ink-secondary">
        Los avisos al asesor salen solos. Aquí se ve quién se desconectó y quién se acerca a los 950 mensajes.
      </p>
      <AuditNote />
    </Page>
  )
}

const COL = ['w-[30%]', 'w-[22%]', 'w-[24%]', 'w-[24%]']

function Page({ children, altas }: { children: React.ReactNode; altas?: { text: string; full: boolean } | null }) {
  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <TeamHomeTabs />
      {altas && (
        <div className="mb-4 flex">
          <span
            title="Meta permite conectar 10 números nuevos cada 7 días mientras termina la verificación del negocio de Oqupa."
            className={`inline-flex min-h-8 items-center rounded-full px-3.5 font-sans text-[13px] font-medium uppercase tracking-[0.6px] [font-variant-numeric:lining-nums_tabular-nums] ${
              altas.full ? 'bg-red-soft text-error-strong' : 'bg-white text-ink inset-ring-1 inset-ring-border'
            }`}
          >
            {altas.text}
          </span>
        </div>
      )}
      {children}
    </div>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex min-w-0 flex-col justify-between">
      <dt><Label as="span" className="text-[12px]!">{label}</Label></dt>
      <dd className="mt-1 font-serif text-[28px] leading-8 font-normal text-ink [font-variant-numeric:lining-nums_tabular-nums]">{value}</dd>
    </div>
  )
}

function Who({ row }: { row: HealthRow }) {
  const name = row.name || 'Asesor sin nombre'
  return (
    <span className="flex min-w-0 items-center gap-3">
      <Avatar name={name} size={36} />
      <span className="truncate font-sans text-[15px] font-medium text-ink">{name}</span>
    </span>
  )
}

const DOT: Record<ConnTone, string> = { off: 'bg-error', risk: 'bg-boost', ok: 'bg-secondary' }

/** ¿Conectado?: a disconnected number is red (the brand alert red), at risk yellow, connected green. */
function Connection({ row }: { row: HealthRow }) {
  const w = connectionWord(row)
  return (
    <span
      data-tone={w.tone}
      className={`inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full py-1 font-sans text-[13.5px] font-medium ${
        w.tone === 'off' ? 'bg-red-soft px-2.5 text-error-strong' : 'text-ink'
      }`}
    >
      <span aria-hidden="true" className={`h-2.5 w-2.5 rounded-full ${DOT[w.tone]}`} />
      <span><span className="sr-only">¿Conectado? </span>{w.text}</span>
    </span>
  )
}

const BAR: Record<UsageTone, string> = { ok: 'bg-secondary', near: 'bg-boost', full: 'bg-error' }

/** «640 de 950» over a bar: green, amber from 900, red at 950 with the pause. */
function Usage({ row, month }: { row: HealthRow; month: string }) {
  const u = usageOf(row)
  if (!u) return <span className="text-[14px] text-ink-tertiary">Sin datos este mes</span>
  return (
    <div className="lg:max-w-[220px]" data-tone={u.tone}>
      <p className="font-sans text-[14px] font-medium text-ink [font-variant-numeric:lining-nums_tabular-nums]">{u.text}</p>
      <div
        role="meter"
        aria-label="Mensajes de la Asistente este mes"
        aria-valuemin={0}
        aria-valuemax={row.cap}
        aria-valuenow={row.messagesThisMonth ?? 0}
        className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-surface-strong"
      >
        <div className={`h-full rounded-full ${BAR[u.tone]}`} style={{ width: `${Math.round(u.fill * 100)}%` }} />
      </div>
      {u.tone === 'full' && <p className="mt-1 text-[13px] text-ink-secondary">{pausedUntil(month)}</p>}
      {u.tone === 'near' && <p className="mt-1 text-[13px] text-ink-secondary">Cerca del tope</p>}
    </div>
  )
}
