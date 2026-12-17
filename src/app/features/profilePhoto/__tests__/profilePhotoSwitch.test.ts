// PRO-12 — whose photo the website shows for the signed-in account.
import { describe, it, expect } from 'vitest'
import { ownPhotoRef, PROFILE_PHOTO_SWITCH } from '../profilePhotoSwitch'

describe('ownPhotoRef', () => {
  it('uses the same switch name as the app (PRO-02)', () => {
    expect(PROFILE_PHOTO_SWITCH).toBe('profilePhoto')
  })
  it('off: only photoUrl, exactly as before', () => {
    expect(ownPhotoRef({ photoKey: 'user-photos/u1/1.webp', photoUrl: 'https://x/p.jpg' }, false)).toBe('https://x/p.jpg')
    expect(ownPhotoRef({ photoKey: 'user-photos/u1/1.webp' }, false)).toBeUndefined()
  })
  it('on: the key the app and the website save, else the old photoUrl', () => {
    expect(ownPhotoRef({ photoKey: 'user-photos/u1/1.webp', photoUrl: 'https://x/p.jpg' }, true)).toBe('user-photos/u1/1.webp')
    expect(ownPhotoRef({ photoUrl: 'https://x/p.jpg' }, true)).toBe('https://x/p.jpg')
    expect(ownPhotoRef({}, true)).toBeUndefined()
    expect(ownPhotoRef(null, true)).toBeUndefined()
  })
})
