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

/** `single` (NEG-32, H5 «Renueva tu plan»): a flow of one step — one bar, «Paso 1 de 1». */
export default function NegocioFlowHeader({ step, done = false, title = 'Activar Oqupa Negocio', closeTo = '/planes', single = false }: { step: string; done?: boolean; title?: string; closeTo?: string; single?: boolean }) {
  const of = single ? 'Paso 1 de 1' : 'Paso 2 de 2'
  const user = useAuthStore((s) => s.user)
  const ownPhoto = useOwnPhotoRef(user)
  const name = user?.name?.trim() || user?.email || ''
  const phoneHide = done ? 'max-sm:hidden' : ''
  return (
    <header className="sticky top-0 z-30 border-b border-border bg-white px-4 sm:px-6" data-testid="negocio-flow-header">
      <div className="mx-auto flex min-h-[56px] max-w-[920px] flex-wrap items-center gap-x-3 sm:flex-nowrap sm:gap-x-4">
        <Link to="/" aria-label="Oqupa" className={`${done ? 'max-sm:order-1' : 'max-sm:hidden'} shrink-0 sm:order-1`}>
          <img src={logo} alt="" className="h-7 w-auto" />
        </Link>
        <span aria-hidden="true" className="hidden h-6 w-px bg-border sm:order-2 sm:block" />
        <span className={`font-sans text-sm font-medium text-ink max-sm:order-2 max-sm:flex-1 max-sm:text-center sm:order-3 sm:whitespace-nowrap ${phoneHide}`}>{title}</span>
        <span aria-hidden="true" className={`flex gap-1.5 max-sm:order-4 max-sm:w-full max-sm:pb-2 sm:order-4 sm:min-w-[72px] sm:max-w-[300px] sm:flex-1 ${phoneHide}`}>
          <span className="h-[5px] flex-1 rounded-[3px] bg-secondary" />
          {!single && <span className="h-[5px] flex-1 rounded-[3px] bg-secondary" />}
        </span>
        <span className={`font-sans text-xs text-ink-secondary max-sm:order-3 sm:order-5 sm:whitespace-nowrap sm:text-[13px] ${phoneHide}`}>
          <span className="sm:hidden">{of}</span>
          <span className="max-sm:hidden">{`${of} · ${step}`}</span>
        </span>
        <Link to={closeTo} aria-label="Cerrar" className={`flex size-11 items-center justify-center rounded-full text-ink hover:bg-surface-muted max-sm:-ml-2 max-sm:order-1 sm:order-6 sm:-mr-2 sm:ml-auto ${phoneHide}`}>
          <X aria-hidden="true" className="h-5 w-5" />
        </Link>
        {done && (
          <span className="ml-auto max-sm:order-3 sm:hidden">
            <Avatar name={name} photoUrl={ownPhoto ? profilePhoto(ownPhoto) : undefined} size={36} />
          </span>
        )}
      </div>
    </header>
  )
}
