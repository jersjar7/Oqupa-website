// The place the welcome card names: the departamento the map opens on — where
// this browser last left the map, else the default view — read from the same
// national index the search uses. `ready` turns true once it is known or
// cannot be (then the title simply has no place).
import { useEffect, useState } from 'react'
import { PeruPlaces } from '@/lib/map/peruPlaces'
import { PIURA_CENTER } from '@/lib/constants'
import { loadMapboxCamera } from '@/components/explore/mapbox/mapCamera'

export function useWelcomePlace(): { ready: boolean; place: string | null } {
  const [state, setState] = useState<{ ready: boolean; place: string | null }>({ ready: false, place: null })
  useEffect(() => {
    let off = false
    const at = loadMapboxCamera() ?? PIURA_CENTER
    PeruPlaces.load()
      .then((index) => { if (!off) setState({ ready: true, place: index.departmentNameAt(at.lat, at.lng) }) })
      .catch(() => { if (!off) setState({ ready: true, place: null }) })
    return () => { off = true }
  }, [])
  return state
}
