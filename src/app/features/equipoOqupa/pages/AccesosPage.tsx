import { FileClock, ServerCog, ShieldCheck } from 'lucide-react'
import { Avatar } from '@/app/components/ui'
import { useSetPageMeta } from '@/app/components/shell/pageMetaContext'
import { peopleWith, TEAM_AREAS } from '@/app/features/access/people'
import { AREA_OPENS, areaLabel } from '../opsWords'
import { Panel } from '../components/QueueStates'
import { TeamHomeTabs } from '../components/TeamHomeBits'

/**
 * PUB-28 — Accesos (concept M18, w-ops-access): who can open each team area,
 * read straight from the one access list (people.ts, ADR-028). Supervisión
 * only (the route's guard). The list is part of the site's code, so this page
 * shows nothing the code does not already hold; changing it is an edit to
 * people.ts and the server's copy, reviewed before it ships.
 */
export default function AccesosPage() {
  useSetPageMeta({ title: 'Accesos' })
  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <TeamHomeTabs />
      <p className="mb-4 max-w-[640px] text-[15px] leading-[22px] text-ink-secondary">
        Una sola lista para todas las páginas internas. Se cambia en el código y se revisa antes de publicarse.
      </p>
      <Panel className="p-0! sm:p-0!">
        <table className="w-full border-collapse text-left">
          <caption className="sr-only">Quién puede abrir cada área</caption>
          <thead className="hidden lg:table-header-group">
            <tr className="border-b border-border">
              {['Área', 'Qué abre', 'Personas'].map((h) => (
                <th key={h} scope="col" className="px-6 py-3 font-sans text-sm font-medium uppercase tracking-[0.6px] text-ink-secondary">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {TEAM_AREAS.map((area) => {
              const people = peopleWith(area)
              return (
                <tr key={area} className="flex flex-col gap-1.5 px-5 py-4 lg:table-row lg:px-0 lg:py-0">
                  <th scope="row" className="font-sans text-[15px] font-medium text-ink lg:w-[160px] lg:px-6 lg:py-3.5">{areaLabel(area)}</th>
                  <td className="text-[14.5px] leading-5 text-ink-secondary lg:px-6 lg:py-3.5">{AREA_OPENS[area]}</td>
                  <td className="lg:w-[240px] lg:px-6 lg:py-3.5">
                    {people.length === 0 ? (
                      <span className="text-sm text-ink-tertiary">Nadie</span>
                    ) : (
                      <ul className="flex flex-wrap gap-x-3 gap-y-1.5">
                        {people.map((p) => (
                          <li key={p.email} className="inline-flex items-center gap-1.5 text-[14px] text-ink">
                            <Avatar name={p.name} size={26} />
                            {p.name}
                          </li>
                        ))}
                      </ul>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </Panel>

      <ul className="mt-5 grid gap-3 lg:grid-cols-3">
        {[
          { icon: ShieldCheck, text: 'Cada área se da por separado. Estar en una no abre las demás.' },
          { icon: ServerCog, text: 'El servidor revisa la lista otra vez antes de mostrar cada dato.' },
          { icon: FileClock, text: 'Cada apertura y cada decisión queda en el registro.' },
        ].map(({ icon: Icon, text }) => (
          <li key={text} className="flex items-start gap-3 rounded-card bg-white px-4 py-3.5 text-[14.5px] leading-5 text-ink shadow-card inset-ring-1 inset-ring-border/70">
            <Icon aria-hidden="true" className="mt-0.5 h-[18px] w-[18px] shrink-0 text-secondary" strokeWidth={2} />
            {text}
          </li>
        ))}
      </ul>
    </div>
  )
}
