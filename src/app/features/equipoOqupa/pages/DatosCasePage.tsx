import { useParams } from 'react-router-dom'
import { BackLink } from '@/app/components/ui'
import { useSetPageMeta } from '@/app/components/shell/pageMetaContext'
import { AuditNote } from '../components/TeamHomeBits'
import DatosCase from '../datos/DatosCase'

/**
 * PUB-36 — one personal-data request, at /app/equipo-oqupa/datos/:caseId,
 * opened from Hoy or from the queue. No client gate, as every case page: the
 * server checks the Privacidad area, sends nothing to anyone else and logs
 * the try.
 */
export default function DatosCasePage() {
  const { caseId = '' } = useParams()
  useSetPageMeta({ title: 'Pedido de datos' })
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <BackLink to="/app/equipo-oqupa/datos">Pedidos de datos</BackLink>
      <p className="mt-3 text-[14.5px] text-ink-secondary">
        Una persona pide ver, corregir o eliminar sus datos. La ley da 20 días hábiles para la copia y 10 para corregir o eliminar.
      </p>
      <div className="mt-4">
        <DatosCase caseId={caseId} />
      </div>
      <AuditNote />
    </div>
  )
}
