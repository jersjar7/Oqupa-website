import { Link, useNavigate } from 'react-router-dom'
import { Plus } from 'lucide-react'
import { Button, EmptyState as ConceptEmptyState } from '@/app/components/ui'
import { useConceptAlign } from '@/lib/conceptAlign'

const NEW_LISTING_PATH = '/app/listings/new'

export default function EmptyState() {
  const drawn = useConceptAlign()
  const navigate = useNavigate()

  // ALN-03 (concept w-misprops-empty, m-w-misprops-empty; batch B note 4),
  // behind the webConceptAlign switch: the app's title, a house, and the
  // orange PUBLICAR.
  if (drawn) {
    return (
      <ConceptEmptyState
        icon="house"
        title="No tienes propiedades publicadas"
        line="Publica gratis tu propiedad en el mapa de Piura."
        action={{ label: 'Publicar', variant: 'publish', icon: <Plus className="h-5 w-5" strokeWidth={2.6} aria-hidden="true" />, onClick: () => navigate(NEW_LISTING_PATH) }}
        className="py-16 [&>h2]:max-w-[360px] [&>p]:max-w-[340px]"
      />
    )
  }

  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-primary/10">
        <Plus className="h-10 w-10 text-primary" />
      </div>
      <h2 className="mt-6 font-serif text-[28px] font-normal text-text-primary">
        No tienes publicaciones
      </h2>
      <p className="mt-2 max-w-sm text-base text-text-secondary">
        Publica gratis tu propiedad en el mapa de Piura.
      </p>
      <Link to={NEW_LISTING_PATH} className="mt-6">
        <Button>
          <Plus className="h-5 w-5" />
          Publicar
        </Button>
      </Link>
    </div>
  )
}
