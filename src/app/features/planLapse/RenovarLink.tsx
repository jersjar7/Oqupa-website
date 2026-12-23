// NEG-32 — RENOVAR NEGOCIO (H2, H4): a link to «Renueva tu plan». Nothing is bought here; it shows only while the website sells
// Negocio (`negocioBilling`), because /negocio/activar answers «no encontrada» otherwise.
import { Link } from 'react-router-dom'
import { conceptButtonLook } from '@/app/components/ui/Button'
import { useSellsNegocio } from '@/app/features/negocioFree/components/GratisParts'
import { RENEW_BUTTON, RENEW_PATH } from './lapseWords'

export default function RenovarLink({ className = '' }: { className?: string }) {
  if (!useSellsNegocio()) return null
  return <Link to={RENEW_PATH} className={`${conceptButtonLook('main')} min-h-[46px] shrink-0 px-6 text-sm ${className}`.trim()}>{RENEW_BUTTON}</Link>
}
