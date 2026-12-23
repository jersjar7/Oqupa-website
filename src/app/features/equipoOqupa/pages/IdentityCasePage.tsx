import { useParams } from 'react-router-dom'
import { BackLink } from '@/app/components/ui'
import { useSetPageMeta } from '@/app/components/shell/pageMetaContext'
import { AuditNote } from '../components/TeamHomeBits'
import IdentityReview from '../identity/IdentityReview'

/**
 * PUB-30 — one identity review (concept M7, M8), at
 * /app/equipo-oqupa/identidad/:caseId, opened from Hoy. No client gate, as
 * every case page: the server checks the Identidad area, sends nothing to
 * anyone else and logs the try.
 */
export default function IdentityCasePage() {
  const { caseId = '' } = useParams()
  useSetPageMeta({ title: 'Revisión de identidad' })
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <BackLink to="/app/equipo-oqupa">Hoy</BackLink>
      <div className="mt-4">
        <IdentityReview caseId={caseId} />
      </div>
      <AuditNote />
    </div>
  )
}
