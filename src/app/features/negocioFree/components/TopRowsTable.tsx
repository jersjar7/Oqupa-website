// «Tus propiedades · últimos 30 días» — the table of three rows both Resumen
// pages draw (PRO-14's independent asesor, PRO-15's Gratis inmobiliaria):
// the listing, its state and its own numbers. `rows` null = still loading.
import { DataRow, DataTable, TableLoadingRows } from '@/app/components/ui/DataTable'
import { STATUS_DOT, statusLabel } from '@/app/components/ui/StatusChip'
import { thumbnail } from '@/lib/imageUrl'
import { fmt } from '@/app/features/analytics/words'
import type { Row } from '@/app/features/negocio/services/negocioService'
import { chipStatus } from '@/app/features/negocio/lib/negocioNumbers'
import { placeLine, priceLine } from '@/app/features/negocio/lib/rowWords'
import { W } from '../negocioFreeWords'

const feminine = (type: string | null) => type !== 'departamento' && type !== 'terreno' && type !== 'local'

export default function TopRowsTable({ rows }: { rows: Row[] | null }) {
  const columns = [W.colProperty, W.colStatus, W.colShown, W.colSeen, W.colWhatsapp]
  return (
    <DataTable label="Tus propiedades" columns={columns}>
      {rows === null ? <TableLoadingRows columns={columns.length} rows={3} /> : rows.map((r) => (
        <DataRow key={r.id} label={`${placeLine(r)}, ${priceLine(r)}`} onOpen={() => window.open(`/property/${r.id}`, '_blank', 'noopener')}>
          <td>
            <span className="flex min-w-[220px] items-center gap-3 py-2">
              {r.photoKey
                ? <img src={thumbnail(r.photoKey)} alt="" className="h-12 w-16 shrink-0 rounded-[9px] object-cover" />
                : <span aria-hidden="true" className="h-12 w-16 shrink-0 rounded-[9px] bg-surface-strong" />}
              <span className="min-w-0">
                <span className="block font-sans font-bold text-ink">{priceLine(r)}</span>
                <span className="block text-sm text-ink-secondary">{placeLine(r)}</span>
              </span>
            </span>
          </td>
          <td className="whitespace-nowrap">
            <span className="inline-flex items-center gap-2 font-sans text-sm font-medium uppercase tracking-[0.6px]">
              <span aria-hidden="true" className={`size-[9px] rounded-full ${STATUS_DOT[chipStatus(r.status)]}`} />
              {statusLabel(chipStatus(r.status), feminine(r.propertyType) ? 'f' : 'm')}
            </span>
          </td>
          {(['shown', 'seen', 'whatsapp'] as const).map((k) => {
            const v = r.numbers ? r.numbers.totals[k] : null
            return (
              <td key={k} className="font-medium tabular-nums">
                {v === null ? <span className="text-ink-tertiary">—</span> : fmt(v)}
              </td>
            )
          })}
        </DataRow>
      ))}
    </DataTable>
  )
}
