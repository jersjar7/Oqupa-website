// PRO-12 — the website's profile photo, the same states as the app's
// ProfilePhotoController (PRO-02): a new photo shows at once under a ring
// that fills (w-photo-uploading), a failure brings the old photo back with a
// red line and Reintentar (w-photo-failed), Quitar does not ask and Deshacer
// brings the same photo back (w-photo-removed). Every change is saved at
// once; the photo never waits for GUARDAR.

export type PhotoProblem = 'notUploaded' | 'unreadable'
export type PhotoPhase = 'idle' | 'uploading' | 'failed'

export type UploadResult = { key: string; problem?: never } | { key?: never; problem: PhotoProblem }

export interface ProfilePhotoGateway {
  /** Uploads the cropped photo; its R2 key, or why not. */
  upload(photo: Blob, onProgress: (fraction: number) => void): Promise<UploadResult>
  /** Makes `key` the account's photo. False when it was not saved. */
  save(key: string): Promise<boolean>
  /** Deshacer: puts `key` back only if no newer photo was saved meanwhile (another tab, the app). */
  restore(key: string): Promise<boolean>
  /** Takes the photo off the account. False when it was not saved. */
  remove(): Promise<boolean>
}

export interface PhotoState {
  /** The saved photo (an R2 key or an old https URL); null shows the initials. */
  photoKey: string | null
  /** The photo being uploaded, shown before it is saved. */
  preview: string | null
  phase: PhotoPhase
  problem: PhotoProblem | null
  /** How full the ring is, 0–1. */
  progress: number
}

export class ProfilePhotoController {
  private _state: PhotoState
  private lastPhoto: Blob | null = null
  private lastPreview: string | null = null
  private removedKey: string | null = null
  /** A Quitar on its way: a late one must not land after a new photo. */
  private removing = false
  private listeners = new Set<() => void>()

  constructor(private readonly gateway: ProfilePhotoGateway, photoKey: string | null | undefined) {
    this._state = { photoKey: photoKey || null, preview: null, phase: 'idle', problem: null, progress: 0 }
  }

  get state(): PhotoState { return this._state }
  get isUploading(): boolean { return this._state.phase === 'uploading' }
  /** Reintentar is offered: the upload failed and trying again could work. */
  get canRetry(): boolean {
    return this._state.phase === 'failed' && this._state.problem === 'notUploaded' && this.lastPhoto !== null
  }
  /** Deshacer is still possible. */
  get canUndo(): boolean { return this.removedKey !== null && this._state.photoKey === null }

  subscribe = (l: () => void): (() => void) => {
    this.listeners.add(l)
    return () => { this.listeners.delete(l) }
  }

  private set(patch: Partial<PhotoState>) {
    this._state = { ...this._state, ...patch }
    this.listeners.forEach((l) => l())
  }

  /** The photo was changed elsewhere (the app, another tab): follow it when nothing is happening here. */
  syncSaved(photoKey: string | null | undefined) {
    if (this.isUploading || this._state.phase === 'failed') return
    const k = photoKey || null
    if (k === this._state.photoKey) return
    if (k !== null) this.removedKey = null
    this.set({ photoKey: k })
  }

  /** Uploads `photo` (already cropped) and makes it the photo. Ignored while another upload runs. */
  async useNewPhoto(photo: Blob, previewUrl: string): Promise<boolean> {
    if (this.isUploading || this.removing) return false
    this.lastPhoto = photo
    this.lastPreview = previewUrl
    this.removedKey = null
    return this.send(photo, previewUrl)
  }

  /** Reintentar: the same photo again. */
  async retry(): Promise<boolean> {
    const photo = this.lastPhoto
    if (!this.canRetry || !photo) return false
    return this.send(photo, this.lastPreview ?? '')
  }

  private async send(photo: Blob, previewUrl: string): Promise<boolean> {
    this.set({ preview: previewUrl || null, problem: null, phase: 'uploading', progress: 0.05 })
    const uploaded = await this.gateway.upload(photo, (p) => {
      const next = Math.min(0.95, Math.max(0, p))
      if (this.isUploading && next > this._state.progress) this.set({ progress: next })
    })
    const key = uploaded.key
    const saved = key !== undefined && (await this.gateway.save(key))
    if (saved) {
      this.lastPhoto = null
      this.lastPreview = null
      this.set({ photoKey: key, preview: null, phase: 'idle', problem: null, progress: 1 })
    } else {
      this.set({ preview: null, phase: 'failed', problem: uploaded.problem ?? 'notUploaded', progress: 0 })
    }
    return saved
  }

  /** The chosen file could not be opened as a photo. */
  couldNotOpen() {
    this.lastPhoto = null
    this.lastPreview = null
    this.set({ preview: null, phase: 'failed', problem: 'unreadable', progress: 0 })
  }

  /** A new choice starts: the red line goes. */
  clearProblem() {
    if (this._state.phase !== 'failed') return
    this.set({ phase: 'idle', problem: null })
  }

  /** Quitar, without asking: the initials show at once. False (and the photo back) when not saved. */
  async remove(): Promise<boolean> {
    const previous = this._state.photoKey
    if (previous === null || this.isUploading || this.removing) return false
    this.removedKey = previous
    this.removing = true
    this.set({ photoKey: null, phase: 'idle', problem: null })
    let ok = false
    try { ok = await this.gateway.remove() } finally { this.removing = false }
    if (!ok && this._state.photoKey === null && this.removedKey === previous) {
      this.removedKey = null
      this.set({ photoKey: previous })
    }
    return ok
  }

  /** Deshacer after Quitar: the same photo back. */
  async undoRemove(): Promise<boolean> {
    const previous = this.removedKey
    if (previous === null || this._state.photoKey !== null || this.isUploading) return false
    this.removedKey = null
    this.set({ photoKey: previous })
    const ok = await this.gateway.restore(previous)
    if (!ok && this._state.photoKey === previous) this.set({ photoKey: null })
    return ok
  }
}
