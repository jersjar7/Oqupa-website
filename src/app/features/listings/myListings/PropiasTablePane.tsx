// PUB-14 — Mis propiedades' Propias as a table: the period of the numbers,
// the asesor banners first (PUB-16), then one row per listing. Loaded lazily
// by ListingsPage, only while the table's switches are on.
import { useState } from 'react'
import EmptyState from '@/app/features/dashboard/components/EmptyState'
import OwnerAsesorArea from '@/app/features/asesores/components/OwnerAsesorArea'
import { listingsNeedingOffers } from '@/app/features/asesores/hooks/useOwnerAsesorClaims'
import { useOwnerAnalytics } from '@/app/features/analytics/useOwnerAnalytics'
import type { PeriodKey } from '@/app/features/analytics/types'
import type { Listing } from '@/types/listing'
import type { PaneProps } from '../pages/ListingsPage'
import OwnerListingsTable, { NumbersPeriod } from './OwnerListingsTable'
import OwnerTableSkeleton from './OwnerTableSkeleton'

/** PUB-14 — the table: period, the asesor banners first, then one row per listing. */
export default function PropiasTable({ items, isLoading, error, refetch, ownerId, onStopNotice }: PaneProps) {
  const [period, setPeriod] = useState<PeriodKey>('30')
  // The nightly numbers (ADR-058), read only once there is something to number.
  const analytics = useOwnerAnalytics(items && items.length > 0 ? ownerId : undefined)
  if (isLoading) return <OwnerTableSkeleton />
  if (error) return <LoadError refetch={refetch} />
  if (!items || items.length === 0) return <div className="mt-8"><EmptyState /></div>
  const table = (asesorNameOf?: (l: Listing) => string | undefined) => (
    <OwnerListingsTable items={items} analytics={analytics} period={period} asesorNameOf={asesorNameOf} />
  )
  return (
    <div className="mt-6">
      <div className="flex justify-end">
        <NumbersPeriod value={period} onChange={setPeriod} />
      </div>
      {/* PUB-16: interested asesores first, in their quiet green banner. */}
      {listingsNeedingOffers(items.map((i) => i.listing)).length > 0
        ? <OwnerAsesorArea ownerId={ownerId} items={items} onNotice={onStopNotice}>{table}</OwnerAsesorArea>
        : table()}
    </div>
  )
}

function LoadError({ refetch }: { refetch: () => unknown }) {
  return (
    <div className="mt-8 text-center">
      <p className="text-error-strong">No pudimos cargar tus publicaciones. Revisa tu internet y vuelve a intentarlo.</p>
      <button
        onClick={() => void refetch()}
        className="mt-3 min-h-11 rounded-full border-[1.5px] border-secondary px-6 font-sans text-sm font-bold uppercase tracking-[1px] text-secondary hover:text-secondary-hover"
      >
        Reintentar
      </button>
    </div>
  )
}

