// DISC-31 — /inmobiliarias. Off (the default), the address is read as a page
// address like any other, exactly as before the switch existed.
import { lazy, Suspense } from 'react'
import { useCapabilitySwitchState } from '@/lib/capabilitySwitches'
import { DIRECTORY_SWITCH } from './directoryModel'

const DirectoryPage = lazy(() => import('./DirectoryPage'))
const CompanyBySlugPage = lazy(() => import('@/app/features/companyPages/pages/CompanyPage').then((m) => ({ default: m.CompanyBySlugPage })))

export default function DirectoryRoute() {
  const on = useCapabilitySwitchState(DIRECTORY_SWITCH)
  if (on === 'loading') return null
  return <Suspense fallback={null}>{on ? <DirectoryPage /> : <CompanyBySlugPage slug="inmobiliarias" />}</Suspense>
}
