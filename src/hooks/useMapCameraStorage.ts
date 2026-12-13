import { useState, useCallback } from 'react'

const STORAGE_KEY = 'oqupa-map-camera'

interface SavedCamera {
  lat: number
  lng: number
  zoom: number
}

function loadCamera(): SavedCamera | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (
      typeof parsed.lat === 'number' &&
      typeof parsed.lng === 'number' &&
      typeof parsed.zoom === 'number'
    ) {
      return parsed as SavedCamera
    }
    return null
  } catch {
    return null
  }
}

export function useMapCameraStorage() {
  const [savedCamera] = useState<SavedCamera | null>(loadCamera)

  const saveCamera = useCallback((lat: number, lng: number, zoom: number) => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ lat, lng, zoom }))
    } catch {
      // Ignore quota errors
    }
  }, [])

  return { savedCamera, saveCamera }
}

/**
 * Sets where the map opens next (DISC-04: Ya se vendió's VER PARECIDAS CERCA
 * opens it where the sold home was). The same record the map saves itself.
 */
export function rememberMapCamera(lat: number, lng: number, zoom: number): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ lat, lng, zoom }))
  } catch {
    // Storage blocked: the map opens where it would have anyway.
  }
}
