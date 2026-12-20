// NEG-06 — where the Analítica maps look: around the districts that have a
// number (the city of Piura in the concept), or the whole departamento when
// none has. Pure, so it is tested without a map.

export type LngLatBox = [[number, number], [number, number]]

/** The departamento de Piura. */
export const REGION_BOX: LngLatBox = [[-81.35, -6.4], [-79.2, -4.05]]

/** All of Peru (PE-08: the «Perú» view). */
export const PERU_BOX: LngLatBox = [[-81.4, -18.4], [-68.6, -0.03]]

interface Feature { properties?: Record<string, unknown> | null; geometry?: { type: string; coordinates: unknown } | null }

/** Each district's box, by code. */
export function boxesByCode(geo: { features?: Feature[] }): Map<string, LngLatBox> {
  const out = new Map<string, LngLatBox>()
  for (const f of geo.features ?? []) {
    const code = f.properties?.ubigeo
    if (typeof code !== 'string' || !f.geometry) continue
    let minX = Infinity; let minY = Infinity; let maxX = -Infinity; let maxY = -Infinity
    const walk = (c: unknown) => {
      if (!Array.isArray(c)) return
      if (typeof c[0] === 'number' && typeof c[1] === 'number') {
        const [x, y] = c as [number, number]
        if (x < minX) minX = x; if (x > maxX) maxX = x
        if (y < minY) minY = y; if (y > maxY) maxY = y
        return
      }
      for (const k of c) walk(k)
    }
    walk(f.geometry.coordinates)
    if (Number.isFinite(minX)) out.set(code, [[minX, minY], [maxX, maxY]])
  }
  return out
}

/** The box around every outline of a file (PE-08: a whole departamento). */
export function unionBox(boxes: Map<string, LngLatBox>): LngLatBox {
  let minX = Infinity; let minY = Infinity; let maxX = -Infinity; let maxY = -Infinity
  for (const [[x0, y0], [x1, y1]] of boxes.values()) {
    minX = Math.min(minX, x0); minY = Math.min(minY, y0); maxX = Math.max(maxX, x1); maxY = Math.max(maxY, y1)
  }
  return Number.isFinite(minX) ? [[minX, minY], [maxX, maxY]] : REGION_BOX
}

/** The box around the shaded places (district codes, or province codes = the first 6 characters). */
export function focusBox(boxes: Map<string, LngLatBox>, keys: string[], fallback: LngLatBox = REGION_BOX): LngLatBox {
  let minX = Infinity; let minY = Infinity; let maxX = -Infinity; let maxY = -Infinity
  for (const [code, [[x0, y0], [x1, y1]]] of boxes) {
    if (!keys.some((k) => code === k || (k.length === 6 && code.startsWith(k)))) continue
    minX = Math.min(minX, x0); minY = Math.min(minY, y0); maxX = Math.max(maxX, x1); maxY = Math.max(maxY, y1)
  }
  return Number.isFinite(minX) ? [[minX, minY], [maxX, maxY]] : fallback
}
