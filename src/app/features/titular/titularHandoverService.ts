// ACC-12 — the heir's side of a titular's hand-over (acceptTitularHandover,
// lib/titular-exit.js). The server decides everything and answers in Spanish.
import { getFunctions, httpsCallable } from 'firebase/functions'

export interface HandoverFacts {
  inmName: string
  fromName: string
  deleteAt: number | null
  needsRuc: boolean
}

export type HandoverAnswer =
  | ({ status: 'ok' } & HandoverFacts)
  | { status: 'accepted'; inmName: string }
  | { status: 'refused'; message: string }

const FAILED = 'No pudimos completar esto. Vuelve a intentarlo.'

async function call(data: Record<string, unknown>): Promise<HandoverAnswer> {
  const fn = httpsCallable<Record<string, unknown>, Record<string, unknown> | null>(
    getFunctions(undefined, 'southamerica-east1'), 'acceptTitularHandover', { timeout: 130_000 },
  )
  try {
    const { data: d } = await fn(data)
    const text = (v: unknown) => (typeof v === 'string' ? v : '')
    if (d?.status === 'ok') {
      return {
        status: 'ok',
        inmName: text(d.inmName),
        fromName: text(d.fromName),
        deleteAt: typeof d.deleteAt === 'number' ? d.deleteAt : null,
        needsRuc: d.needsRuc === true,
      }
    }
    if (d?.status === 'accepted') return { status: 'accepted', inmName: text(d.inmName) }
    return { status: 'refused', message: text(d?.message) || FAILED }
  } catch {
    return { status: 'refused', message: FAILED }
  }
}

export const previewHandover = () => call({ preview: true })
export const acceptHandover = (ruc: string) => call({ ruc })
