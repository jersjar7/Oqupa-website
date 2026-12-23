// PUB-04b — Editar's "Fotos" card (concept w-x-edit): the listing's photos
// and any new ones, in one grid with Paso 1's pieces (PhotoGrid,
// PhotoDropZone): click one to make it the cover, drag to reorder, × removes
// it with Deshacer. Nothing is uploaded or deleted until GUARDAR CAMBIOS.
//
// Kept photos are R2 keys; new ones are files. Their order goes into the form
// store as the older edit's photo page left it (existingPhotoUrls, photos,
// photoOrder), which the shared save engine reads (saveListingEdit).
import { useEffect } from 'react'
import { toast } from 'sonner'
import { PhotoDropZone, PhotoGrid, PhotoNoticeLine, usePhotoNotice, useFullPhotoDropGuard } from '@/app/components/ui'
import type { GridPhoto } from '@/app/components/ui/PhotoGrid'
import { useListingFormStore } from '@/stores/listingFormStore'
import { thumbnail } from '@/lib/imageUrl'
import { usePhotoQueue, MAX_PHOTOS } from '@/app/features/listings/components/photos/usePhotoQueue'
import { minPhotosFor } from '@/app/features/listings/components/photos/minPhotos'

/** What the Fotos card still needs before saving, or null. */
export function editPhotosError(count: number, originalCount: number): string | null {
  const min = minPhotosFor({ isEditMode: true, originalCount })
  if (count >= min) return null
  return min === 1 ? 'Deja al menos 1 foto.' : `Deja al menos ${min} fotos.`
}

export default function EditarFotos({ error }: { error?: string | null }) {
  const data = useListingFormStore((s) => s.data)
  const updateData = useListingFormStore((s) => s.updateData)
  // Read once: the queue owns the photos from here on.
  const queue = usePhotoQueue({
    existingPhotoUrls: data.existingPhotoUrls,
    existingPhotoBlurHashes: data.existingPhotoBlurHashes,
    photos: data.photos,
  })
  const { items, previewUrls, toSubmitData } = queue
  const { notice, setNotice } = usePhotoNotice(items.length)
  useFullPhotoDropGuard(items.length, MAX_PHOTOS, setNotice)

  // Every change goes into the form at once; GUARDAR CAMBIOS reads it there.
  useEffect(() => {
    updateData(toSubmitData())
  }, [items, toSubmitData, updateData])

  const grid: GridPhoto[] = items.map((it) => ({
    id: it.id,
    src: it.type === 'existing' ? thumbnail(it.url) : previewUrls.get(it.file) ?? '',
    status: 'ready',
  }))

  return (
    <div>
      <PhotoGrid
        layout="strip"
        photos={grid}
        onChange={(next) => queue.setOrder(next.map((g) => g.id))}
        onRemoved={(photo, index) => {
          const removed = items.find((it) => it.id === photo.id)
          if (!removed) return
          toast('Quitaste una foto.', {
            action: { label: 'Deshacer', onClick: () => queue.restore(removed, index) },
          })
        }}
        trailing={items.length < MAX_PHOTOS ? (
          <PhotoDropZone compact count={items.length} max={MAX_PHOTOS} onFiles={(files) => queue.addFiles(files)} onNotice={setNotice} icon="image" />
        ) : undefined}
      />
      <PhotoNoticeLine notice={notice} />
      {error && (
        <p role="alert" data-wizard-error className="mt-3 font-sans text-[15px] leading-5 text-error-strong">{error}</p>
      )}
    </div>
  )
}
