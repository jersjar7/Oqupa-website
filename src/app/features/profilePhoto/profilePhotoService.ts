// PRO-12 — the profile photo through the same path as the app (PRO-02):
// getUploadUrl with category `user` signs a PUT for user-photos/{uid}/…, the
// photo goes straight to R2, then one targeted write of photoKey on
// users/{uid} — never the whole document.
import { httpsCallable } from 'firebase/functions'
import { doc, updateDoc, deleteField, serverTimestamp, runTransaction } from 'firebase/firestore'
import { db, functions } from '@/lib/firebase'
import { withTimeout } from '@/lib/withTimeout'
import type { ProfilePhotoGateway, UploadResult } from './profilePhotoController'

/** The whole upload (link, PUT) gets this long: the ring must not spin forever. */
export const UPLOAD_TIMEOUT_MS = 60_000
/** A write that never answers (offline) counts as not saved after this. */
export const WRITE_TIMEOUT_MS = 15_000

const TYPES = new Set(['image/webp', 'image/jpeg'])

/** A key this account's own upload produced, or an old https photo (Deshacer after an old Google photo). */
export function isOwnPhoto(uid: string, key: string): boolean {
  const k = key.trim()
  if (!k) return false
  if (k.startsWith('https://')) return true
  return new RegExp(`^user-photos/${uid.replace(/[^A-Za-z0-9_-]/g, '')}/[A-Za-z0-9._-]+$`).test(k) && !k.includes('..')
}

function put(url: string, photo: Blob, type: string, onProgress: (f: number) => void, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('PUT', url)
    xhr.setRequestHeader('Content-Type', type)
    xhr.upload.onprogress = (e) => { if (e.lengthComputable && e.total > 0) onProgress(e.loaded / e.total) }
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`status ${xhr.status}`)))
    xhr.onerror = () => reject(new Error('network'))
    xhr.onabort = () => reject(new Error('aborted'))
    signal.addEventListener('abort', () => xhr.abort(), { once: true })
    xhr.send(photo)
  })
}

export function createProfilePhotoGateway(uid: string): ProfilePhotoGateway {
  const write = async (fields: Record<string, unknown>): Promise<boolean> => {
    try {
      await withTimeout(updateDoc(doc(db, 'users', uid), fields), WRITE_TIMEOUT_MS, 'profile photo write')
      return true
    } catch {
      return false
    }
  }

  return {
    async upload(photo, onProgress): Promise<UploadResult> {
      const type = photo.type
      if (!TYPES.has(type)) return { problem: 'unreadable' }
      const ctrl = new AbortController()
      const run = async (): Promise<string> => {
        const getUploadUrl = httpsCallable<
          { category: string; entityId: string; fileCount: number; contentType: string },
          { uploads: Array<{ uploadUrl: string; objectKey: string }> }
        >(functions, 'getUploadUrl')
        const { data } = await getUploadUrl({ category: 'user', entityId: uid, fileCount: 1, contentType: type })
        const u = data?.uploads?.[0]
        if (!u?.uploadUrl || !u.objectKey || !isOwnPhoto(uid, u.objectKey) || u.objectKey.startsWith('https://')) {
          throw new Error('bad upload link')
        }
        onProgress(0.15)
        // The PUT fills the ring from 15 % to 90 %; the save does the rest.
        await put(u.uploadUrl, photo, type, (f) => onProgress(0.15 + f * 0.75), ctrl.signal)
        return u.objectKey
      }
      try {
        const key = await withTimeout(run(), UPLOAD_TIMEOUT_MS, 'profile photo upload', () => ctrl.abort())
        return { key }
      } catch {
        return { problem: 'notUploaded' }
      }
    },

    async save(key) {
      if (!isOwnPhoto(uid, key)) return false
      return write({ photoKey: key.trim(), updatedAt: serverTimestamp() })
    },

    async restore(key) {
      if (!isOwnPhoto(uid, key)) return false
      try {
        // Only onto an account still without a photo: a newer one (another tab, the app) wins.
        return await withTimeout(runTransaction(db, async (tx) => {
          const ref = doc(db, 'users', uid)
          const snap = await tx.get(ref)
          const cur = snap.exists() ? (snap.data() as Record<string, unknown>) : null
          if (!cur || cur['photoKey'] || cur['photoUrl']) return false
          tx.update(ref, { photoKey: key.trim(), updatedAt: serverTimestamp() })
          return true
        }), WRITE_TIMEOUT_MS, 'profile photo restore')
      } catch {
        return false
      }
    },

    remove() {
      // Every reader falls back to the old photoUrl: it must go too, or the old photo would come back.
      return write({ photoKey: deleteField(), photoUrl: deleteField(), updatedAt: serverTimestamp() })
    },
  }
}
