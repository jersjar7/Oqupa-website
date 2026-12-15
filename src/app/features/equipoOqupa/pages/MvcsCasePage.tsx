import { useParams } from 'react-router-dom'
import { BackLink } from '@/app/components/ui'
import { useSetPageMeta } from '@/app/components/shell/pageMetaContext'
import { AuditNote } from '../components/TeamHomeBits'
import MvcsCheck from '../mvcs/MvcsCheck'

/**
 * PUB-31 — one asesor's MVCS number to check (concept M9), at
 * /app/equipo-oqupa/registro-asesores/:caseId, opened from Hoy or from the
 * applications page. No client gate, as every case page: the server checks
 * the Verificar area, sends nothing to anyone else and logs the try.
 */
export default function MvcsCasePage() {
  const { caseId = '' } = useParams()
  useSetPageMeta({ title: 'Registro de asesores' })
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <BackLink to="/app/equipo-oqupa">Hoy</BackLink>
      <p className="mt-3 text-[14.5px] text-ink-secondary">
        Confirmamos a mano el N.º del Registro del Agente Inmobiliario antes de mostrarlo en el perfil.
      </p>
      <div className="mt-4">
        <MvcsCheck caseId={caseId} />
      </div>
      <AuditNote />
    </div>
  )
}
