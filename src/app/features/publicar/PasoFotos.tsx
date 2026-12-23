// Paso 1 · Fotos (concept w-pub1, m-w-pub1). Drag photos in or choose them,
// up to 20; click one to make it the cover; drag to reorder; × removes it
// with Deshacer. The photos go into the draft at once (kept in this browser,
// ADR-043 D11) and travel to the server with PUBLICAR, as before.
import { useEffect, useMemo, useRef, useState } from 'react'
import { Lightbulb } from 'lucide-react'
import { toast } from 'sonner'
import { PhotoDropZone, PhotoGrid, PhotoNoticeLine, usePhotoNotice, useFullPhotoDropGuard } from '@/app/components/ui'
import type { GridPhoto } from '@/app/components/ui/PhotoGrid'
import { useListingFormStore } from '@/stores/listingFormStore'
import { MAX_PHOTOS } from '@/app/features/listings/components/photos/usePhotoQueue'
import { MIN_PHOTOS } from './wizardModel'
import { usePhonePublicar } from './phonePublicar'

/** One stable id and preview address per chosen file. */
function usePreviews(files: File[]): { ids: Map<File, string>; urls: Map<File, string> } {
  const ids = useRef(new WeakMap<File, string>())
  const urls = useRef(new Map<File, string>())
  const counter = useRef(0)
  const out = useMemo(() => {
    const idMap = new Map<File, string>()
    for (const f of files) {
      if (!ids.current.has(f)) ids.current.set(f, `foto-${counter.current++}`)
      idMap.set(f, ids.current.get(f)!)
      if (!urls.current.has(f)) urls.current.set(f, URL.createObjectURL(f))
    }
    return { ids: idMap, urls: urls.current }
  }, [files])
  // Previews of photos no longer in the draft are let go.
  useEffect(() => {
    for (const [f, u] of urls.current) {
      if (!files.includes(f)) {
        URL.revokeObjectURL(u)
        urls.current.delete(f)
      }
    }
  }, [files])
  useEffect(() => () => {
    for (const u of urls.current.values()) URL.revokeObjectURL(u)
    urls.current.clear()
  }, [])
  return out
}

/** The cover's preview address, for "Así la verán". */
export function useCoverUrl(files: File[]): string | undefined {
  const [url, setUrl] = useState<string | undefined>()
  const cover = files[0]
  useEffect(() => {
    if (!cover) {
      setUrl(undefined)
      return
    }
    const u = URL.createObjectURL(cover)
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [cover])
  return url
}

export default function PasoFotos({ error }: { error?: string }) {
  const photos = useListingFormStore((s) => s.data.photos)
  const updateData = useListingFormStore((s) => s.updateData)
  const { ids, urls } = usePreviews(photos)
  const phone = usePhonePublicar()
  const { notice, setNotice } = usePhotoNotice(photos.length)
  useFullPhotoDropGuard(photos.length, MAX_PHOTOS, setNotice)

  const setPhotos = (next: File[]) =>
    updateData({ photos: next, photoOrder: next.map((_, index) => ({ type: 'new' as const, index })) })

  const grid: GridPhoto[] = photos.map((f) => ({ id: ids.get(f)!, src: urls.get(f)!, status: 'ready' }))
  const byId = new Map(photos.map((f) => [ids.get(f)!, f]))

  const add = (files: File[]) => setPhotos([...useListingFormStore.getState().data.photos, ...files].slice(0, MAX_PHOTOS))

  return (
    <div>
      <h1 className="font-serif text-[28px] font-normal leading-[34px] text-ink lg:text-[34px] lg:leading-10">Agrega fotos</h1>
      <p className="mt-1.5 text-base text-ink-secondary">
        <span className="hidden lg:inline">Arrastra fotos aquí o elígelas. Hasta {MAX_PHOTOS}. Haz clic en una para elegir la portada. Arrastra las fotos para cambiar el orden.</span>
        <span className="lg:hidden">Toca una foto para elegirla como portada. Mantén presionada una foto y arrástrala para cambiar el orden.</span>
      </p>

      <div className="mt-5">
        {photos.length === 0 ? (
          <PhotoDropZone count={0} max={MAX_PHOTOS} onFiles={add} onNotice={setNotice} className="[&>button]:h-[220px] lg:[&>button]:h-[260px]" icon={phone ? 'camera' : 'image'} hint={phone ? `Mínimo ${MIN_PHOTOS} fotos` : undefined} />
        ) : (
          <PhotoGrid
            layout="cover"
            photos={grid}
            onChange={(next) => setPhotos(next.map((g) => byId.get(g.id)!).filter(Boolean))}
            onRemoved={(photo, index) => {
              const file = byId.get(photo.id)
              if (!file) return
              toast('Quitaste una foto.', {
                action: {
                  label: 'Deshacer',
                  onClick: () => {
                    const now = useListingFormStore.getState().data.photos
                    if (now.includes(file) || now.length >= MAX_PHOTOS) return
                    setPhotos([...now.slice(0, index), file, ...now.slice(index)])
                  },
                },
              })
            }}
            trailing={photos.length < MAX_PHOTOS ? (
              <PhotoDropZone compact count={photos.length} max={MAX_PHOTOS} onFiles={add} onNotice={setNotice} icon={phone ? 'camera' : 'image'} solid={phone} />
            ) : undefined}
          />
        )}
      </div>

      <PhotoNoticeLine notice={notice} />

      {error && (
        <p role="alert" data-wizard-error className="mt-3 font-sans text-[15px] leading-5 text-error-strong">{error}</p>
      )}
      {photos.length > 0 && photos.length < MIN_PHOTOS && !error && (
        <p className="mt-3 text-[15px] leading-5 text-ink-secondary">
          {MIN_PHOTOS - photos.length === 1 ? 'Agrega 1 foto más para seguir.' : `Agrega ${MIN_PHOTOS - photos.length} fotos más para seguir.`}
        </p>
      )}

      <div className="mt-5 flex items-start gap-3 rounded-[16px] bg-yellow-soft px-4 py-3.5">
        <Lightbulb aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-ink" strokeWidth={2} />
        <p className="text-[15px] leading-[22px] text-ink">Fotos con luz de día y de cada ambiente ayudan a que la gente entienda {phone ? 'la casa' : 'el lugar'}.</p>
      </div>
    </div>
  )
}
