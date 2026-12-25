// STU-SHAPE-WEB — the video's shape. A module of its own (no network, nothing to mock), like presenter.ts: the request page, Creando,
// the project page, Mis proyectos and the api all read the same two values; anything else the server says is dropped.
// Decision 2026-12-25 (ADR-121, app repo): vertical 9:16 is the default; horizontal 16:9 is the choice. The wire name is `landscape`.
export type Shape = 'vertical' | 'landscape'
export const DEFAULT_SHAPE: Shape = 'vertical'
export const asShape = (v: unknown): Shape | undefined => (v === 'vertical' || v === 'landscape' ? v : undefined)

/**
 * Which shapes the server says it can make (`request.shapes` in the answer of studio.video.request.read). The choice is shown only when
 * it lists `landscape`; an older server sends nothing, so the page stays as it was and sends no `shape`.
 */
export const asShapes = (v: unknown): Shape[] => (Array.isArray(v) ? v.map(asShape).filter((s): s is Shape => s !== undefined) : [])
export const canChooseShape = (shapes: readonly Shape[] | undefined): boolean => !!shapes && shapes.includes('landscape')

/** «Video vertical» / «Video horizontal»; plain «Video» while the shape is not known. */
export const videoWord = (s: Shape | undefined): string => (s === 'landscape' ? 'Video horizontal' : s === 'vertical' ? 'Video vertical' : 'Video')
