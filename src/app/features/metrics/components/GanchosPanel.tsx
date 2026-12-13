import type { DashboardHooks, HookShareDestination, HookWeek } from '@/hooks/useDashboardSeries'
import { shortDay } from '../lib/series'

/**
 * Números → Ganchos (AN-05a, platform spec 04 §7): the hooks week by week,
 * team left out. Read by Jerson for four weeks before phases 10–12 (OPS-03).
 * A week that ends before its line could count shows "—", never 0; a hook
 * whose switch is off says "Apagado".
 */

/** Weeks shown, newest first. The document holds 12; eight fit the read. */
const WEEKS_SHOWN = 8

type SwitchKey = keyof DashboardHooks['switches']

interface Line {
  label: string
  value: (w: HookWeek) => number
  since: (h: DashboardHooks) => string | null
  /** Switch whose "off" is shown beside this line. */
  switchKey?: SwitchKey
  sub?: boolean
}

const earliest = (days: Array<string | null>) => days.filter((d): d is string => Boolean(d)).sort()[0] ?? null

const share = (key: HookShareDestination, label: string, kitOnly = false): Line => ({
  label,
  value: (w) => w.shares[key],
  since: (h) => h.since.shares[key],
  // Only the kit's own images and ficha need the kit; plain links work without it.
  switchKey: kitOnly ? 'shareKit' : undefined,
  sub: true,
})

const LINES: Line[] = [
  {
    label: 'Llegadas por enlace compartido',
    value: (w) => w.sharesTotal,
    since: (h) => earliest(Object.values(h.since.shares)),
  },
  share('whatsapp', 'WhatsApp'),
  share('whatsapp_estado', 'Estado de WhatsApp', true),
  share('instagram_story', 'Historia de Instagram', true),
  share('ficha_qr', 'Ficha (código QR)', true),
  share('facebook', 'Facebook e Instagram'),
  share('share', 'Otros enlaces compartidos'),
  { label: 'Informes enviados', value: (w) => w.reportsSent, since: (h) => h.since.reportsSent, switchKey: 'ownerReports' },
  { label: 'Informes abiertos', value: (w) => w.reportsOpened, since: (h) => h.since.reportOpens, switchKey: 'ownerReports' },
  { label: 'Aperturas de informes', value: (w) => w.reportOpens, since: (h) => h.since.reportOpens, switchKey: 'ownerReports' },
  { label: 'Contactos nuevos (leads)', value: (w) => w.leadsNew, since: (h) => h.since.leadsNew, switchKey: 'leads' },
  { label: 'Visitas agendadas', value: (w) => w.visitsBooked, since: (h) => h.since.visitsBooked, switchKey: 'visits' },
]

const num = (v: number) => v.toLocaleString('es-PE')

function weekLabel(w: HookWeek) {
  return w.partial ? `Esta semana (hasta el ${shortDay(w.to)})` : `Semana del ${shortDay(w.week)}`
}

export default function GanchosPanel({ hooks }: { hooks: DashboardHooks | null | undefined }) {
  if (!hooks) {
    return (
      <p className="font-sans text-sm text-text-secondary">
        Aún no hay números de ganchos. Aparecen después de la actualización de esta noche.
      </p>
    )
  }
  const weeks = [...hooks.weeks].reverse().slice(0, WEEKS_SHOWN)
  return (
    <>
      <div className="overflow-x-auto rounded-2xl border border-border bg-white">
        <table className="w-full min-w-[640px] border-collapse font-sans text-sm">
          <thead>
            <tr className="border-b border-border text-left">
              <th scope="col" className="sticky left-0 bg-white px-4 py-3 text-[11px] font-medium uppercase tracking-wider text-text-secondary">
                Gancho
              </th>
              {weeks.map((w) => (
                <th
                  key={w.week}
                  scope="col"
                  className="min-w-[96px] px-3 py-3 text-right align-bottom text-[11px] font-medium uppercase tracking-wider text-text-secondary"
                >
                  {weekLabel(w)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {LINES.map((line) => {
              const since = line.since(hooks)
              const off = line.switchKey ? hooks.switches[line.switchKey] === false : false
              return (
                <tr key={line.label} className="border-b border-border last:border-b-0">
                  <th
                    scope="row"
                    className={`sticky left-0 bg-white py-3 pr-3 text-left align-top font-medium sm:min-w-[230px] ${
                      line.sub ? 'pl-8 font-normal text-text-secondary' : 'pl-4 text-text-primary'
                    }`}
                  >
                    {line.label}
                    {off && (
                      <span className="ml-2 whitespace-nowrap rounded bg-background-secondary px-1.5 py-px align-[1px] text-[10px] font-medium uppercase tracking-wide text-text-secondary">
                        Apagado
                      </span>
                    )}
                  </th>
                  {weeks.map((w) => {
                    const counted = since !== null && w.to >= since
                    return (
                      <td
                        key={w.week}
                        className={`whitespace-nowrap px-3 py-3 text-right align-top tabular-nums ${
                          counted ? 'text-text-primary' : 'text-text-tertiary'
                        }`}
                      >
                        {counted ? num(line.value(w)) : '—'}
                      </td>
                    )
                  })}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <div className="mt-4 flex flex-col gap-2 font-sans text-sm text-text-primary">
        <p>
          Semanas de lunes a domingo, hora de Lima, hasta ayer. «—»: ese gancho aún no existía esa semana. «Apagado»: está
          desactivado en este entorno. Informes abiertos: cuántos informes distintos se abrieron; aperturas: cuántas
          veces (una por aparato al día).
        </p>
        <p>
          Las llegadas cuentan visitas desde un enlace compartido, no los toques en «Compartir». WhatsApp y Facebook
          incluyen también enlaces pegados a mano; Facebook incluye Instagram. Si alguien del equipo comparte un listado que no es suyo, no se puede
          distinguir: cuenta cuando lo abre alguien de fuera. Los listados del equipo, y lo que el equipo ve o abre con
          su sesión iniciada, nunca cuentan.
        </p>
      </div>
    </>
  )
}
