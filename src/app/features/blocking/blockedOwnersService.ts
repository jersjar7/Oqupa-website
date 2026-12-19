// BLK-01: the writes on the account's blocked list, the same documents the
// app writes (oqupa: lib/services/4_infrastructure/blocking/
// firestore_account_blocks_gateway.dart). The rules accept only
// {name?, photoKey?, blockedAt: server time}; only she reads or changes it.
import { deleteDoc, doc, serverTimestamp, setDoc } from 'firebase/firestore'
import { db } from '@/lib/firebase'
import type { BlockedOwner } from './blockedOwnersStore'

const PHOTO_KEY = /^(user|company)-photos\/[A-Za-z0-9_-]+\/[A-Za-z0-9_-][A-Za-z0-9._-]*$/

/** The fields stored for a block: what the rules accept, nothing else. */
export function blockFields(owner: BlockedOwner): Record<string, unknown> {
  const out: Record<string, unknown> = { blockedAt: serverTimestamp() }
  const name = owner.name?.trim()
  if (name) out.name = name.slice(0, 80)
  const photo = owner.photoKey
  if (photo && photo.length <= 200 && PHOTO_KEY.test(photo) && !photo.includes('..')) out.photoKey = photo
  return out
}

function blockRef(uid: string, ownerId: string) {
  return doc(db, 'users', uid, 'blockedOwners', ownerId)
}

export const blockedOwnersService = {
  /** Blocks one publisher (GAP-02's Bloquear usuario will call this). */
  async block(uid: string, owner: BlockedOwner): Promise<void> {
    if (!owner.ownerId || owner.ownerId === uid) return
    await setDoc(blockRef(uid, owner.ownerId), blockFields(owner))
  },
  /** DESBLOQUEAR: his listings come back on the website and the app. */
  async unblock(uid: string, ownerId: string): Promise<void> {
    await deleteDoc(blockRef(uid, ownerId))
  },
}
