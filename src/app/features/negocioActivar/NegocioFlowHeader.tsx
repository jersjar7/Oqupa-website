// NEG-28 — the thin header of «Activar Negocio» (concept F5 / F9, L67; ADR-038 «dentro de un flujo»): the logo, the
// flow's name, two bars, «Paso 2 de 2 · …» and a close. At phone width the logo goes and the bars sit under the title
// (L67). On «Negocio activo» a phone shows the plain header of the site, the logo and her photo (L70).
import { Link } from 'react-router-dom'
import { X } from 'lucide-react'
import Avatar from '@/app/components/ui/Avatar'
import { useAuthStore } from '@/stores/authStore'
import { useOwnPhotoRef } from '@/app/features/profilePhoto/profilePhotoSwitch'
import { profilePhoto } from '@/lib/imageUrl'
import logo from '@/assets/images/Oqupa_FullLogo_multicolor.webp'

export default function NegocioFlowHeader({ step, done = false }: { step: string; done?: boolean }) {
  const user = useAuthStore((s) => s.user)
  const ownPhoto = useOwnPhotoRef(user)
  const name = user?.name?.trim() || user?.email || ''
  const phoneHide = done ? 'max-sm:hidden' : ''
  return (
    <header className="sticky top-0 z-30 border-b border-border bg-white px-4 sm:px-6" data-testid="negocio-flow-header">
      <div className="mx-auto flex min-h-[56px] max-w-6xl flex-wrap items-center gap-x-3 sm:gap-x-4">
        <Link to="/planes" aria-label="Cerrar" className={`order-1 -ml-2 flex size-11 items-center justify-center rounded-full text-ink hover:bg-surface-muted sm:order-last sm:-mr-2 ${phoneHide}`}>
          <X aria-hidden="true" className="h-5 w-5" />
        </Link>
        <Link to="/" aria-label="Oqupa" className={`${done ? 'order-1' : 'hidden'} shrink-0 sm:order-1 sm:block`}>
          <img src={logo} alt="" className="h-7 w-auto" />
        </Link>
        <span aria-hidden="true" className="order-2 hidden h-6 w-px bg-border sm:block" />
        <span className={`order-2 flex-1 text-center font-sans text-sm font-medium text-ink sm:flex-none sm:text-left ${phoneHide}`}>Activar Oqupa Negocio</span>
        <span aria-hidden="true" className={`order-5 flex w-full gap-1.5 pb-2 sm:order-3 sm:w-[220px] sm:pb-0 lg:w-[300px] sm:flex-none sm:mx-auto ${phoneHide}`}>
          <span className="h-[5px] flex-1 rounded-[3px] bg-secondary" />
          <span className="h-[5px] flex-1 rounded-[3px] bg-secondary" />
        </span>
        <span className={`order-3 font-sans text-xs text-ink-secondary sm:order-4 sm:text-[13px] ${phoneHide}`}>
          <span className="sm:hidden">Paso 2 de 2</span>
          <span className="max-sm:hidden">{`Paso 2 de 2 · ${step}`}</span>
        </span>
        {done && (
          <span className="order-4 ml-auto sm:hidden">
            <Avatar name={name} photoUrl={ownPhoto ? profilePhoto(ownPhoto) : undefined} size={36} />
          </span>
        )}
      </div>
    </header>
  )
}
