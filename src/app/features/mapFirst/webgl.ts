// VAR-02 — the map needs WebGL. A browser without it (or with it switched off)
// must get the landing page at `/`, never an error.
export function webglAvailable(): boolean {
  try {
    const canvas = document.createElement('canvas')
    return !!(canvas.getContext('webgl2') || canvas.getContext('webgl'))
  } catch {
    return false
  }
}
