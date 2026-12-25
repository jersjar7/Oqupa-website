// STU-WEB-REQ — the pill with «Crear» and «Mis proyectos» at the top of the Estudio IA pages (concept w-ea-crear). «Plantillas»
// belongs to the templates page, which is not part of the video request; it is added there.
// STU-UX-NAV: a switch between two views of one place REPLACES the history entry, so Back leaves Estudio instead of ping-ponging.
import { Link } from 'react-router-dom'
import { FolderOpen, Sparkles } from 'lucide-react'
import { FOCUS_RING } from '@/app/components/ui/states'
import { CREAR } from './videoWords'

export default function EstudioTabs({ current }: { current: 'crear' | 'proyectos' }) {
  const base = `inline-flex h-11 items-center gap-2 rounded-full px-5 font-sans text-[15px] font-medium ${FOCUS_RING}`
  return (
    <nav aria-label="Estudio IA" className="inline-flex items-center gap-1 rounded-full bg-white p-1 shadow-light">
      <Link to="/app/estudio" replace aria-current={current === 'crear' ? 'page' : undefined} className={`${base} ${current === 'crear' ? 'bg-secondary text-white' : 'text-ink hover:bg-green-soft'}`}>
        <Sparkles aria-hidden="true" className="h-[18px] w-[18px]" />{CREAR.tabCrear}
      </Link>
      <Link to="/app/estudio/proyectos" replace aria-current={current === 'proyectos' ? 'page' : undefined} className={`${base} ${current === 'proyectos' ? 'bg-secondary text-white' : 'text-ink hover:bg-green-soft'}`}>
        <FolderOpen aria-hidden="true" className="h-[18px] w-[18px]" />{CREAR.tabProyectos}
      </Link>
    </nav>
  )
}
