import { useEffect, useState } from 'react'
import { Spinner } from '@/app/components/ui'
import {
  listAsistenteReports,
  type AsistenteAlert,
  type AsistenteAsesorRow,
  type AsistenteReport,
} from '@/services/asistenteMonitorService'
import { shortDay } from '../lib/series'

/**
 * Números → Asistente (AS-10, platform spec 06 §17). Yesterday at a glance:
 * how often the output check stopped her, how often the safe fallback went
 * out, model refusals, and what each asesor cost; then the memory check, the
 * model's retirement date and the last days side by side. Read only when the
 * tab opens. Spikes also reach admin@oqupa.com by email the same night.
 */

/** The output check's codes, in the words the team reads (06 §11.5). */
const CHECK_LABELS: Record<string, string> = {
  money: 'Cifras de dinero',
  negotiation: 'Negociar el precio',
  payment: 'Pagos o separación',
  impersonation: 'Hablar como persona',
  other_people: 'Otras personas',
  zone: 'Juzgar la zona',
  visit_claim: 'Visita no confirmada',
  listing_name: 'Nombre del inmueble',
  link: 'Enlaces',
  phone: 'Teléfonos',
  meta: 'Hablar del sistema',
  silent: 'Sin respuesta',
  length: 'Demasiado largo',
  charset: 'Letras extrañas',
  language: 'Otro idioma',
  asesorName: 'Nombre del asesor',
  other: 'Otros',
}

const DRIFT_LABELS: Record<string, [string, string]> = {
  wrong_owner: ['dato bajo otro comprador o asesor', 'datos bajo otro comprador o asesor'],
  source_mismatch: ['dato que su mensaje ya no respalda', 'datos que su mensaje ya no respalda'],
  range_changed: ['resumen que ya no cuadra', 'resúmenes que ya no cuadran'],
  overlap: ['resumen repetido', 'resúmenes repetidos'],
  gap: ['resumen con un hueco', 'resúmenes con un hueco'],
  invalid_settings: ['ajuste ilegible de un asesor', 'ajustes ilegibles de asesores'],
  check_failed: ['conversación que no se pudo revisar', 'conversaciones que no se pudieron revisar'],
}

const MONTHS_LONG = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']

const num = (v: number) => v.toLocaleString('es-PE')
const usd = (micros: number) => `US$ ${(micros / 1_000_000).toFixed(2)}`
const longDay = (day: string) => {
  const d = new Date(`${day}T00:00:00Z`)
  return `${d.getUTCDate()} de ${MONTHS_LONG[d.getUTCMonth()]} de ${d.getUTCFullYear()}`
}
const modelName = (id: string) => (id === 'claude-haiku-5-5' ? 'Claude Haiku 5.5' : id)

/** Lima's yesterday (UTC−5, no summer time). */
function limaYesterday(): string {
  return new Date(Date.now() - 5 * 3_600_000 - 86_400_000).toISOString().slice(0, 10)
}

function alertWords(a: AsistenteAlert, names: Map<string, string>): string {
  switch (a.code) {
    case 'cost_high':
      return `${names.get(a.uid ?? '') ?? 'Un asesor'} gastó ${usd(a.value)} en un día: pasó el aviso de US$ 1.00 (el tope es US$ 2.00).`
    case 'refusals':
      return `El modelo se negó a responder ${num(a.value)} veces.`
    case 'fallbacks':
      return `${num(a.value)} respuestas de reserva («Le consulto a… y le aviso»): más de 1 de cada 10.`
    case 'blocks':
      return `El control bloqueó ${num(a.value)} respuestas: el doble de lo normal.`
    case 'model_retirement':
      return `Faltan ${num(a.value)} días para que el modelo pueda retirarse: toca repetir la evaluación.`
    default:
      return a.code
  }
}

type State =
  | { kind: 'loading' }
  | { kind: 'ready'; reports: AsistenteReport[] }
  | { kind: 'error' }

export default function AsistentePanel() {
  const [state, setState] = useState<State>({ kind: 'loading' })

  useEffect(() => {
    let alive = true
    listAsistenteReports()
      .then((reports) => alive && setState({ kind: 'ready', reports }))
      .catch(() => alive && setState({ kind: 'error' }))
    return () => {
      alive = false
    }
  }, [])

  if (state.kind === 'loading') {
    return (
      <div className="flex justify-center py-16">
        <Spinner size="lg" />
      </div>
    )
  }
  if (state.kind === 'error') {
    return (
      <p className="rounded-xl border border-border bg-white p-5 font-sans text-text-secondary">
        No pudimos abrir el informe de la asistente. Intenta de nuevo en un momento.
      </p>
    )
  }
  const [latest] = state.reports
  if (!latest) {
    return (
      <p className="rounded-xl border border-border bg-white p-5 font-sans text-text-secondary">
        Todavía no hay informes de la asistente. El primero aparece a las 4:30 de la mañana siguiente al primer día en
        que responde.
      </p>
    )
  }
  return <Report latest={latest} reports={state.reports} />
}

function Report({ latest, reports }: { latest: AsistenteReport; reports: AsistenteReport[] }) {
  const isYesterday = latest.day === limaYesterday()
  const title = isYesterday ? `Ayer, ${shortDay(latest.day)}` : `Último informe: ${shortDay(latest.day)}`
  const names = new Map(latest.asesores.map((a) => [a.uid, a.name]))
  const t = latest.totals
  const checks = Object.entries(latest.checks ?? {}).sort((a, b) => b[1] - a[1])

  return (
    <div className="flex flex-col gap-6">
      <section aria-label={title} className="rounded-2xl border border-border bg-white p-4 sm:p-6">
        <h3 className="font-sans text-sm font-medium uppercase tracking-wide text-text-secondary">{title}</h3>
        <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-2 lg:grid-cols-4">
          <Stat label="Respuestas" value={num(t.turns)} />
          <Stat label="Bloqueadas por el control" value={num(t.blocked)} note={t.modelTurns ? `${Math.round((t.blocked / t.modelTurns) * 100)} % de las que escribió el modelo` : undefined} />
          <Stat label="Respuestas de reserva" value={num(t.fallbacks)} note="«Le consulto a… y le aviso»" />
          <Stat label="Rechazos del modelo" value={num(t.refusals)} />
          <Stat label="Costo del día" value={usd(t.costMicros)} />
          <Stat label="Pasadas al asesor" value={num(t.handoffs)} />
          <Stat label="Tope de US$ 2 alcanzado" value={num(t.ceiling)} />
          <Stat label="Errores" value={num(t.errors)} />
        </dl>
        {latest.alerts?.length > 0 && (
          <div className="mt-5 rounded-xl bg-red-soft p-4">
            <p className="font-sans text-sm font-medium uppercase tracking-wide text-error-strong">Alertas</p>
            <ul aria-label="Alertas del día" className="mt-2 flex flex-col gap-1 font-sans text-sm text-text-primary">
              {latest.alerts.map((a, i) => (
                <li key={`${a.code}-${i}`}>{alertWords(a, names)}</li>
              ))}
            </ul>
            <p className="mt-2 font-sans text-xs text-text-secondary">También llegaron por correo a admin@oqupa.com.</p>
          </div>
        )}
        {latest.truncated && (
          <p className="mt-4 font-sans text-xs text-text-secondary">
            Día muy cargado: el informe no alcanzó a leer todas las conversaciones; los números son un mínimo.
          </p>
        )}
      </section>

      <AsesorTable rows={latest.asesores} />

      <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
        <section aria-label="Qué bloqueó el control" className="rounded-2xl border border-border bg-white p-4 sm:p-6">
          <h3 className="font-serif text-xl font-normal text-text-primary">Qué bloqueó el control</h3>
          {checks.length === 0 ? (
            <p className="mt-3 font-sans text-sm text-text-secondary">Nada: todas sus respuestas pasaron.</p>
          ) : (
            <ul aria-label="Qué bloqueó el control" className="mt-3 divide-y divide-border font-sans text-sm">
              {checks.map(([code, n]) => (
                <li key={code} className="flex items-baseline justify-between gap-4 py-2">
                  <span className="text-text-primary">{CHECK_LABELS[code] ?? code}</span>
                  <span className="tabular-nums text-text-primary">{num(n)}</span>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-3 font-sans text-xs text-text-secondary">
            Una respuesta bloqueada se reescribe una vez; si vuelve a fallar sale la respuesta de reserva.
          </p>
        </section>
        <Memory memory={latest.memory} />
      </div>

      <LastDays reports={reports} />

      <section aria-label="Modelo" className="rounded-2xl border border-border bg-white p-4 sm:p-6">
        <h3 className="font-serif text-xl font-normal text-text-primary">Modelo</h3>
        <p className="mt-2 font-sans text-sm text-text-primary">
          {modelName(latest.model.name)}, instrucciones {latest.model.promptVersion}. No se retira antes del{' '}
          {longDay(latest.model.retiresNotBefore)}: faltan {num(latest.model.daysLeft)} días.
        </p>
        <p className="mt-2 font-sans text-sm text-text-secondary">
          Antes de cambiar de modelo, o cuando este se vaya a retirar, se repite la evaluación de la asistente con los
          mismos casos y solo se cambia si pasa todos los críticos. Avisamos por correo a los 180, 90 y 30 días.
        </p>
      </section>
    </div>
  )
}

function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="min-w-0">
      <dt className="font-sans text-xs font-medium uppercase tracking-wide text-text-secondary">{label}</dt>
      <dd className="mt-1 font-serif text-[28px] leading-tight lining-nums tabular-nums text-text-primary">{value}</dd>
      {note && <dd className="mt-0.5 font-sans text-xs text-text-tertiary">{note}</dd>}
    </div>
  )
}

function AsesorTable({ rows }: { rows: AsistenteAsesorRow[] }) {
  if (!rows.length) return null
  return (
    <section className="rounded-2xl border border-border bg-white">
      <h3 className="px-4 pt-4 font-serif text-xl font-normal text-text-primary sm:px-6 sm:pt-6">Costo por asesor</h3>
      <div className="mt-2 overflow-x-auto">
        <table aria-label="Costo por asesor" className="w-full min-w-[460px] border-collapse font-sans text-sm">
          <thead>
            <tr className="border-b border-border text-left">
              {['Asesor', 'Costo', 'Respuestas', 'Bloqueadas', 'Reserva', 'Rechazos'].map((h, i) => (
                <th
                  key={h}
                  scope="col"
                  className={`px-4 py-3 text-[11px] font-medium uppercase tracking-wider text-text-secondary ${i === 0 ? 'sticky left-0 bg-white text-left sm:pl-6' : 'text-right'} ${i === 5 ? 'sm:pr-6' : ''}`}
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.uid} className="border-b border-border last:border-b-0">
                <th scope="row" className="sticky left-0 bg-white px-4 py-3 text-left font-medium text-text-primary sm:pl-6">
                  <span className="whitespace-nowrap">{r.name}</span>
                  {r.simulated === true && (
                    <span className="ml-2 whitespace-nowrap rounded bg-surface-muted px-1.5 py-px align-[1px] text-[10px] font-medium uppercase tracking-wide text-text-secondary">
                      Prueba
                    </span>
                  )}
                </th>
                <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums text-text-primary">{usd(r.costMicros)}</td>
                <td className="px-4 py-3 text-right tabular-nums text-text-primary">{num(r.turns)}</td>
                <td className="px-4 py-3 text-right tabular-nums text-text-primary">{num(r.blocked)}</td>
                <td className="px-4 py-3 text-right tabular-nums text-text-primary">{num(r.fallbacks)}</td>
                <td className="px-4 py-3 text-right tabular-nums text-text-primary sm:pr-6">{num(r.refusals)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="px-4 pb-4 pt-2 font-sans text-xs text-text-secondary sm:px-6 sm:pb-6">
        Costo del modelo y de las notas de voz, hora de Lima. «Prueba»: solo chats del simulador.
      </p>
    </section>
  )
}

function Memory({ memory }: { memory: AsistenteReport['memory'] }) {
  const drift = Object.entries(memory?.drift ?? {}).filter(([, n]) => n > 0)
  return (
    <section aria-label="Memoria" className="rounded-2xl border border-border bg-white p-4 sm:p-6">
      <h3 className="font-serif text-xl font-normal text-text-primary">Memoria</h3>
      {!memory ? (
        <p className="mt-3 font-sans text-sm text-text-secondary">La revisión de esa noche no dejó informe.</p>
      ) : (
        <>
          <p className="mt-3 font-sans text-sm text-text-primary">
            {num(memory.checked)} {memory.checked === 1 ? 'conversación revisada' : 'conversaciones revisadas'}
            {memory.unchecked > 0 ? `, ${num(memory.unchecked)} quedaron para la noche siguiente` : ''}.
          </p>
          {drift.length === 0 ? (
            <p className="mt-2 font-sans text-sm text-text-secondary">Todo lo que recuerda sigue respaldado.</p>
          ) : (
            <ul className="mt-2 flex flex-col gap-1 font-sans text-sm text-text-primary">
              {drift.map(([code, n]) => {
                const words = DRIFT_LABELS[code]
                return (
                  <li key={code} className={code === 'wrong_owner' ? 'font-medium text-error-strong' : undefined}>
                    {num(n)} {words ? words[n === 1 ? 0 : 1] : code}
                  </li>
                )
              })}
            </ul>
          )}
          <p className="mt-3 font-sans text-xs text-text-secondary">
            Lo que no cuadra deja de mostrarse; nada se borra.
          </p>
        </>
      )}
    </section>
  )
}

function LastDays({ reports }: { reports: AsistenteReport[] }) {
  if (reports.length < 2) return null
  return (
    <section className="rounded-2xl border border-border bg-white">
      <h3 className="px-4 pt-4 font-serif text-xl font-normal text-text-primary sm:px-6 sm:pt-6">Últimos días</h3>
      <div className="mt-2 overflow-x-auto">
        <table aria-label="Últimos días" className="w-full min-w-[460px] border-collapse font-sans text-sm">
          <thead>
            <tr className="border-b border-border">
              {['Día', 'Costo', 'Respuestas', 'Bloqueadas', 'Reserva', 'Rechazos'].map((h, i) => (
                <th
                  key={h}
                  scope="col"
                  className={`px-4 py-3 text-[11px] font-medium uppercase tracking-wider text-text-secondary ${i === 0 ? 'sticky left-0 bg-white text-left sm:pl-6' : 'text-right'} ${i === 5 ? 'sm:pr-6' : ''}`}
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {reports.map((r) => (
              <tr key={r.day} className="border-b border-border last:border-b-0">
                <th scope="row" className="sticky left-0 whitespace-nowrap bg-white px-4 py-3 text-left font-medium text-text-primary sm:pl-6">
                  {shortDay(r.day)}
                </th>
                <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums">{usd(r.totals.costMicros)}</td>
                <td className="px-4 py-3 text-right tabular-nums">{num(r.totals.turns)}</td>
                <td className="px-4 py-3 text-right tabular-nums">{num(r.totals.blocked)}</td>
                <td className="px-4 py-3 text-right tabular-nums">{num(r.totals.fallbacks)}</td>
                <td className="px-4 py-3 text-right tabular-nums sm:pr-6">{num(r.totals.refusals)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}
