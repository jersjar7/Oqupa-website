// DISC-31 — the Directorio's three server calls: the list and the search
// (callable searchDirectory, ACC-10 / ACC-10b), and Seguir (gateway command
// follow.set, ACC-09). Nothing here sends where anyone is or who is asking.
import { getFunctions, httpsCallable } from 'firebase/functions'
import { send } from '@/app/features/contactos/contactosService'
import { newIdempotencyKey } from '@/app/features/activity/services/undoService'
import { followKey, listRequest, parseListAnswer, type DirectoryCard, type ListAnswer, type ListQuery } from './directoryModel'

export const FOLLOW_FAILED = 'No pudimos guardar esto. Vuelve a intentarlo.'

const callable = () => httpsCallable<unknown, unknown>(getFunctions(undefined, 'southamerica-east1'), 'searchDirectory')

/** One page of cards. Throws when the server is off, unreachable or answers an unknown shape. */
export async function listDirectory(q: ListQuery, after?: string | null): Promise<ListAnswer> {
  const { data } = await callable()(listRequest(q, after))
  const out = parseListAnswer(data)
  if (!out) throw new Error('directory: bad answer')
  return out
}

export interface NameHit { kind: 'inmobiliaria' | 'asesor'; nombre: string; path: string; inmobiliaria?: string }

/** The people and agencies whose name starts like the text (3 letters at least; the server says up to 4 per kind). */
export async function searchPeople(q: string): Promise<NameHit[]> {
  if (q.trim().length < 3) return []
  const { data } = await callable()({ q: q.trim() })
  const list = (data as { results?: unknown } | null)?.results
  if (!Array.isArray(list)) return []
  const out: NameHit[] = []
  for (const r of list as Record<string, unknown>[]) {
    if ((r?.kind !== 'inmobiliaria' && r?.kind !== 'asesor') || typeof r.nombre !== 'string' || typeof r.path !== 'string') continue
    if (!/^\/[A-Za-z0-9\-_/]+$/.test(r.path) || r.path.startsWith('//')) continue
    out.push({ kind: r.kind, nombre: r.nombre, path: r.path, ...(typeof r.inmobiliaria === 'string' ? { inmobiliaria: r.inmobiliaria } : {}) })
  }
  return out
}

/** Seguir / Siguiendo: sets the state, so the same call twice is the same result. */
export async function setFollow(uid: string, card: DirectoryCard, following: boolean):
  Promise<{ ok: true } | { ok: false; message: string }> {
  const out = await send('follow.set', uid, { kind: 'account', id: followKey(card) }, { following }, newIdempotencyKey(), FOLLOW_FAILED)
  return out.ok ? { ok: true } : { ok: false, message: out.message }
}

/** The keys she follows (rules: only her own records, and only while `followsRead` is on); empty on any failure. */
export async function readFollowing(uid: string): Promise<Set<string>> {
  try {
    const [{ collection, getDocs, query, where }, { db }] = await Promise.all([import('firebase/firestore'), import('@/lib/firebase')])
    const snap = await getDocs(query(collection(db, 'follows'), where('uid', '==', uid)))
    const keys = new Set<string>()
    snap.forEach((d) => { const k = (d.data() as { targetKey?: unknown }).targetKey; if (typeof k === 'string') keys.add(k) })
    return keys
  } catch {
    return new Set()
  }
}
