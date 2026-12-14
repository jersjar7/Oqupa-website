// AS-12 — la asistente's terms and copy, website half (platform spec 06 §15).
// Speaks only to the `asistentePrivacy` callable
// (oqupa/functions/lib/asistente/privacy-call.js), always about the signed-in
// account:
//
//   terms                      → the controller–processor terms + his acceptance
//   accept {version, textHash} → records his authorisation of the
//                                sub-processors (DS 016-2024-JUS art. 32.2)
//   copy {cursor?}             → one page of the copy of his la asistente data
//
// Errors come back as our own Spanish lines, never the server's text.
import { getFunctions, httpsCallable } from 'firebase/functions'

export const GENERIC_ERROR = 'No pudimos cargar esto. Vuelve a intentarlo.'
const STALE = 'Estos términos cambiaron. Vuelve a cargar la página.'

export type Block = { type: 'p'; text: string } | { type: 'ul'; items: string[] }

export interface Terms {
  version: string
  textHash: string
  provisional: boolean
  marker: string
  title: string
  intro: Block[]
  sections: Array<{ heading: string; blocks: Block[] }>
}

export interface Acceptance {
  version: string | null
  current: boolean
  acceptedAt: string | null
}

export interface CopyFile {
  format: string
  uid: string | null
  generatedAt: string | null
  documents: Array<{ path: string; data: unknown }>
}

type Failure = { ok: false; message: string }

function callable<T>() {
  return httpsCallable<Record<string, unknown>, T>(getFunctions(undefined, 'southamerica-east1'), 'asistentePrivacy')
}

function failure(err: unknown): Failure {
  const code = err && typeof err === 'object' ? String((err as { code?: unknown }).code ?? '') : ''
  if (code === 'functions/failed-precondition') return { ok: false, message: STALE }
  return { ok: false, message: GENERIC_ERROR }
}

export async function loadTerms(): Promise<{ ok: true; terms: Terms; acceptance: Acceptance | null } | Failure> {
  try {
    const r = await callable<{ terms: Terms; acceptance: Acceptance | null }>()({ action: 'terms' })
    if (!r.data || !r.data.terms || !Array.isArray(r.data.terms.sections)) return { ok: false, message: GENERIC_ERROR }
    return { ok: true, terms: r.data.terms, acceptance: r.data.acceptance ?? null }
  } catch (err) {
    return failure(err)
  }
}

export async function acceptTerms(terms: Pick<Terms, 'version' | 'textHash'>): Promise<{ ok: true; acceptance: Acceptance | null } | Failure> {
  try {
    const r = await callable<{ status: string; acceptance: Acceptance | null }>()({
      action: 'accept', version: terms.version, textHash: terms.textHash,
    })
    return { ok: true, acceptance: r.data ? r.data.acceptance ?? null : null }
  } catch (err) {
    return failure(err)
  }
}

const MAX_PAGES = 500

/** Every page of the copy, joined into one file. */
export async function downloadCopy(): Promise<{ ok: true; copy: CopyFile } | Failure> {
  const copy: CopyFile = { format: '', uid: null, generatedAt: null, documents: [] }
  let cursor: string | null = null
  const seen = new Set<string>()
  try {
    for (let page = 0; page < MAX_PAGES; page += 1) {
      type Page = CopyFile & { nextCursor: string | null }
      const r: { data: Page | null } = await callable<Page>()(cursor ? { action: 'copy', cursor } : { action: 'copy' })
      const d: Page | null = r.data
      if (!d || !Array.isArray(d.documents)) return { ok: false, message: GENERIC_ERROR }
      if (page === 0) {
        copy.format = d.format
        copy.uid = d.uid ?? null
        copy.generatedAt = d.generatedAt ?? null
      }
      copy.documents.push(...d.documents)
      if (!d.nextCursor) return { ok: true, copy }
      if (seen.has(d.nextCursor)) return { ok: false, message: GENERIC_ERROR }
      seen.add(d.nextCursor)
      cursor = d.nextCursor
    }
  } catch (err) {
    return failure(err)
  }
  return { ok: false, message: GENERIC_ERROR }
}
