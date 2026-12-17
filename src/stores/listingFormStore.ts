import { create } from 'zustand'
import type { PropertyType, OperationType, ListingRole, Currency, RentalDurationType } from '@/types/enums'
import type { PhotoUploadResult } from '@/services/storageService'
import { newPublishId } from '@/lib/publishIdentity'
import { clearDraftPhotos, loadDraftPhotos, saveDraftPhotos, DRAFT_MAX_AGE_MS } from './draftPhotos'
import type { EditExpected } from '@/app/features/listings/editListingSave'
import type { SharedHouseChoice } from '@/app/features/publicar/sharedHouse/houseMatch'

export interface ListingFormData {
  // Step 1: Basics
  propertyType: PropertyType | ''
  operationType: OperationType | ''
  rentalDurationType: RentalDurationType | '' // '' for venta
  role: ListingRole | ''

  // Step 2: Details
  description: string
  totalAreaInSquareMeters: number | null
  bedroomCount: number | null
  bathroomCount: number | null
  availableParkingSpaces: number
  propertyAmenities: string[]
  hasPrivateBathroom: boolean // only for habitacion

  // Step 3: Location + Photos
  latitude: number | null
  longitude: number | null
  calle: string
  urbanizacion: string
  distrito: string
  provincia: string
  departamento: string
  showExactLocation: boolean
  // Editing a listing that hides its address: the blurred point the public
  // document holds, and the true one the form was loaded with. Lets the save
  // leave the public document alone when the owner did not move the pin.
  hiddenAddress: HiddenAddress | null
  photos: File[]
  existingPhotoUrls: string[] // for edit mode
  existingPhotoBlurHashes: string[] // parallel to existingPhotoUrls
  originalExistingPhotoUrls: string[] // snapshot at edit-init for delete diff
  originalCoverMicroThumb: string // the cover's blurred preview at edit-init ('' if none)

  // Photo ordering (maps final position to source)
  photoOrder: Array<{ type: 'existing' | 'new'; index: number }>

  // Step 4: Price
  amount: number | null
  currency: Currency
  wantsRealtorHelp: boolean
  maxRealtors: number

  /**
   * PUB-21: her answer on «La casa ya está en Oqupa» (/publicar), sent once
   * the listing is published. Kept with the draft, so a refresh keeps it.
   */
  sharedHouse: SharedHouseChoice | null
}

export interface HiddenAddress {
  publicLatitude: number
  publicLongitude: number
  trueLatitude: number
  trueLongitude: number
  trueCalle: string
}

interface ListingFormState {
  step: number
  direction: number // 1 = forward, -1 = backward
  data: ListingFormData
  isEditMode: boolean
  editListingId: string | null
  editPropertyId: string | null
  /**
   * The draft's publish identity (ADR-043): the new property and listing are
   * named from it, so every attempt to publish this draft writes the same two
   * documents. Created with the draft and stored with it.
   */
  publishId: string
  /** Photos that already reached the server, by photo fingerprint — a retry skips them. */
  uploadedPhotos: Record<string, PhotoUploadResult>
  /**
   * The account the identity was first used by. Another account publishing
   * over a leftover draft gets a fresh identity instead of colliding with it.
   */
  publishOwnerId: string | null
  /**
   * Set the moment the listing is saved. From then on the draft is gone from
   * storage, nothing re-saves it, and the wizard cannot publish again.
   */
  publishedListingId: string | null
  /**
   * True while the wizard must not change page — publishing or saving. The
   * browser's back button is held on the page meanwhile.
   */
  navigationLocked: boolean
  setNavigationLocked: (locked: boolean) => void
  /**
   * The account this draft belongs to (hostile review #1). Another account
   * opening the wizard on the same computer gets a clean draft and a fresh
   * identity — never someone else's photos, address or ids.
   */
  draftOwnerId: string | null
  /** Opening the wizard as `uid`: keep the draft if it is theirs, else drop it. */
  adoptDraftFor: (uid: string) => void
  /** Drops the draft from memory and from this tab's storage (Salir). */
  discardDraft: () => void
  /**
   * Editing: the listing as it was loaded. New limits apply only to fields
   * the owner changes, so an older listing over them stays editable
   * (hostile review #6).
   */
  editBaseline: Partial<ListingFormData> | null
  markEditBaseline: () => void
  /**
   * Editing: the listing's version and the values the command gateway checks
   * (PUB-03/PUB-04), as loaded — or as the gateway last answered.
   */
  editExpected: EditExpected | null
  setEditExpected: (expected: EditExpected | null) => void
  /**
   * Bumped when the server says the listing changed meanwhile ("Alguien
   * cambió esto…"): the edit page reads the listing again and reloads the form.
   * Only ever goes up.
   */
  editReloadToken: number
  requestEditReload: () => void
  setStep: (step: number) => void
  nextStep: () => void
  prevStep: () => void
  updateData: (partial: Partial<ListingFormData>) => void
  setEditMode: (listingId: string, propertyId: string) => void
  /**
   * Opens an edit in memory only. The unfinished new-listing draft and its
   * photos stay stored, untouched (hostile review 2026-11-02 #3).
   */
  startEdit: (listingId: string, propertyId: string) => void
  /** Leaves an edit: the new-listing draft comes back from storage as it was. */
  leaveEdit: () => void
  reset: () => void
  recordUploadedPhoto: (fingerprint: string, result: PhotoUploadResult) => void
  /** Writes the draft (and its identity) to storage now. False if storage refused it. */
  persistDraft: () => boolean
  /** The identity to publish with as `uid`; a fresh one if the draft was another account's. */
  claimPublishIdentity: (uid: string) => string
  /** A fresh identity for `uid` (the old ids turned out to belong to someone else). */
  renewPublishIdentity: (uid: string) => string
  markPublished: (listingId: string) => void
  /**
   * Changes when photos kept from an earlier visit arrive (they load after
   * the page): the photo page starts again with them.
   */
  photosRestoredAt: number
  /** Changes when another tab replaced the draft: the page starts again with it. */
  draftVersion: number
}

export const INITIAL_DATA: ListingFormData = {
  propertyType: '',
  operationType: '',
  rentalDurationType: '',
  role: '',
  description: '',
  totalAreaInSquareMeters: null,
  bedroomCount: null,
  bathroomCount: null,
  availableParkingSpaces: 0,
  propertyAmenities: [],
  hasPrivateBathroom: false,
  latitude: null,
  longitude: null,
  calle: '',
  urbanizacion: '',
  distrito: '',
  provincia: '',
  departamento: '',
  showExactLocation: true,
  hiddenAddress: null,
  photos: [],
  existingPhotoUrls: [],
  existingPhotoBlurHashes: [],
  originalExistingPhotoUrls: [],
  originalCoverMicroThumb: '',
  photoOrder: [],
  amount: null,
  currency: 'PEN',
  wantsRealtorHelp: false,
  maxRealtors: 3,
  sharedHouse: null,
}

const STORAGE_KEY = 'oqupa-listing-form'

/** Publish identities already published in this browser, newest last (any tab). */
const PUBLISHED_KEY = 'oqupa-listing-published'

interface SavedDraft extends Partial<ListingFormData> {
  /** When the draft was last written; a draft untouched for 30 days is dropped. */
  savedAt?: number
  step?: number
  draftOwnerId?: string | null
  publishId?: string
  uploadedPhotos?: Record<string, PhotoUploadResult>
  publishOwnerId?: string | null
}

// ADR-043 D11: the draft is kept across a closed tab (localStorage), and
// still read from this tab's storage, where drafts lived before. It belongs
// to one account (draftOwnerId); another account opening the wizard drops it.
//
// Storage can be blocked (private mode, site data off) and then THROWS.
// Nothing about publishing may fail because of that.
function removeSession() {
  for (const store of [() => localStorage, () => sessionStorage]) {
    try {
      store().removeItem(STORAGE_KEY)
    } catch {
      // Nothing stored, nothing to remove.
    }
  }
}

function loadFromSession(now = Date.now()): SavedDraft {
  for (const store of [() => localStorage, () => sessionStorage]) {
    try {
      const raw = store().getItem(STORAGE_KEY)
      if (!raw) continue
      const draft = JSON.parse(raw) as SavedDraft
      // Untouched for 30 days: dropped (its photos expire with it).
      if (typeof draft.savedAt === 'number' && now - draft.savedAt > DRAFT_MAX_AGE_MS) {
        removeSession()
        return {}
      }
      // Already published from another tab: never brought back.
      if (draft.publishId && wasPublished(draft.publishId)) return {}
      return draft
    } catch {
      // Unreadable here: try the other one, else start clean.
    }
  }
  return {}
}

function publishedIds(): string[] {
  try {
    const raw = localStorage.getItem(PUBLISHED_KEY)
    const ids = raw ? (JSON.parse(raw) as unknown) : []
    return Array.isArray(ids) ? ids.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}

/** True when this draft identity was published — in this tab or another. */
function wasPublished(publishId: string): boolean {
  return publishedIds().includes(publishId)
}

function rememberPublished(publishId: string) {
  try {
    const ids = publishedIds().filter((id) => id !== publishId)
    localStorage.setItem(PUBLISHED_KEY, JSON.stringify([...ids, publishId].slice(-20)))
  } catch {
    // Storage refused: this tab still knows (publishedListingId).
  }
}

function saveToSession(
  step: number,
  data: ListingFormData,
  identity: {
    publishId: string
    uploadedPhotos: Record<string, PhotoUploadResult>
    publishOwnerId: string | null
    draftOwnerId: string | null
  },
): boolean {
  try {
    // Don't save File objects to sessionStorage
    // Photos are files: they are kept in IndexedDB (draftPhotos), not here.
    const { photos: _photos, ...serializable } = data
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ step, ...serializable, ...identity, savedAt: Date.now() }))
    // An older copy in this tab's storage must not outlive this one.
    try {
      sessionStorage.removeItem(STORAGE_KEY)
    } catch {
      // Nothing there.
    }
    return true
  } catch (e) {
    if (e instanceof DOMException && e.name === 'QuotaExceededError') {
      console.warn('Storage quota exceeded — form progress not saved')
    }
    return false
  }
}

// The account signed in on this tab, told by draftOwnerWatch. A draft is
// stamped with it the moment it is started or typed into, so it is never
// left without an owner (second hostile review #1).
let currentAccount: string | null = null

/** Who the store believes is signed in (null: nobody). */
export function getDraftAccount(): string | null {
  return currentAccount
}

/** Who is signed in now (null: nobody). Called by the sign-in watcher. */
export function setDraftAccount(uid: string | null): void {
  currentAccount = uid
}

/**
 * Another tab changed the stored draft (typed, published, signed out): this
 * tab follows it, in memory only, so two tabs never mix two drafts or bring a
 * published one back (hostile review 2026-11-02 #2). Not while editing or
 * publishing here. Started with the sign-in watcher; returns the stop.
 */
export function watchOtherTabs(): () => void {
  if (typeof window === 'undefined') return () => {}
  const onStorage = (e: StorageEvent) => {
    if (e.key !== STORAGE_KEY && e.key !== PUBLISHED_KEY && e.key !== null) return
    const store = useListingFormStore
    const s = store.getState()
    if (s.isEditMode || s.navigationLocked) return
    const stored = draftState(loadFromSession())
    const samePhotos = stored.publishId === s.publishId
    store.setState({
      ...stored,
      data: { ...stored.data, ...(samePhotos ? { photos: s.data.photos, photoOrder: s.data.photoOrder } : {}) },
      publishedListingId: null,
      direction: 1,
      draftVersion: s.draftVersion + 1,
    })
    if (!samePhotos && currentAccount) store.getState().adoptDraftFor(currentAccount)
  }
  window.addEventListener('storage', onStorage)
  return () => window.removeEventListener('storage', onStorage)
}

/** Nothing typed, chosen or uploaded: there is nothing anyone could inherit. */
function isEmptyDraft(step: number, data: ListingFormData, uploads: Record<string, unknown>): boolean {
  if (step !== 1 || data.photos.length > 0 || Object.keys(uploads).length > 0) return false
  const { photos: _p, ...rest } = data
  const { photos: _q, ...initial } = INITIAL_DATA
  return JSON.stringify(rest) === JSON.stringify(initial)
}

/** The draft part of the state, as stored (or a fresh draft when nothing is). */
function draftState(saved: SavedDraft) {
  const {
    publishId: savedPublishId,
    uploadedPhotos: savedUploads,
    publishOwnerId: savedOwner,
    draftOwnerId: savedDraftOwner,
    savedAt: _savedAt,
    step,
    ...data
  } = saved
  return {
    step: step ?? 1,
    data: { ...INITIAL_DATA, ...data, photos: [] as File[] },
    publishId: savedPublishId || newPublishId(),
    uploadedPhotos: savedUploads ?? {},
    publishOwnerId: savedOwner ?? null,
    draftOwnerId: savedDraftOwner ?? null,
  }
}

export const useListingFormStore = create<ListingFormState>((set, get) => {
  // Every save goes through here. After a successful publish — in this tab
  // or another — it does nothing, so a late keystroke, a step change or a
  // second tab cannot bring the published draft back.
  const save = (step: number, data: ListingFormData): boolean => {
    const s = get()
    if (s.publishedListingId) return false
    // Editing is never stored as a draft: it holds the listing's true
    // (possibly hidden) address and belongs to no draft owner. A reload of
    // the edit page loads the listing again from the server (review #2).
    if (s.isEditMode) return false
    if (wasPublished(s.publishId)) {
      set({ publishedListingId: `listing_${s.publishId}` })
      return false
    }
    return saveToSession(step, data, {
      publishId: s.publishId,
      uploadedPhotos: s.uploadedPhotos,
      publishOwnerId: s.publishOwnerId,
      draftOwnerId: s.draftOwnerId,
    })
  }

  return {
    ...draftState(loadFromSession()),
    direction: 1,
    isEditMode: false,
    editListingId: null,
    editPropertyId: null,
    publishedListingId: null,
    navigationLocked: false,
    photosRestoredAt: 0,
    draftVersion: 0,

    adoptDraftFor: (uid) => {
      currentAccount = uid
      const s = get()
      if (s.isEditMode) return
      // A draft saved before owners were recorded goes by who claimed its ids.
      const owner = s.draftOwnerId ?? s.publishOwnerId
      // Someone else's — or nobody's but not empty, which cannot be told
      // apart from someone else's: dropped, fresh ids (reset stamps `uid`).
      const foreign = owner ? owner !== uid : !isEmptyDraft(s.step, s.data, s.uploadedPhotos)
      if (foreign) {
        get().reset()
        return
      }
      if (s.draftOwnerId !== uid) set({ draftOwnerId: uid })
      // The photos of this account's draft, kept from an earlier visit (D11).
      if (s.data.photos.length === 0 && !isEmptyDraft(s.step, s.data, s.uploadedPhotos)) {
        const draft = s.publishId
        void loadDraftPhotos(uid, draft).then((files) => {
          const now = get()
          if (
            files.length === 0 || now.publishId !== draft || now.draftOwnerId !== uid ||
            now.isEditMode || now.publishedListingId || now.data.photos.length > 0
          ) return
          set({
            data: { ...now.data, photos: files, photoOrder: files.map((_, index) => ({ type: 'new' as const, index })) },
            photosRestoredAt: Date.now(),
          })
        })
      }
    },

    discardDraft: () => {
      // Signing out on purpose: nobody is signed in on this tab any more.
      currentAccount = null
      get().reset()
    },

    editBaseline: null,
    markEditBaseline: () => set({ editBaseline: { ...get().data } }),

    editExpected: null,
    setEditExpected: (expected) => set({ editExpected: expected }),
    editReloadToken: 0,
    requestEditReload: () => set({ editReloadToken: get().editReloadToken + 1 }),

    setNavigationLocked: (locked) => set({ navigationLocked: locked }),

    setStep: (step) => {
      const dir = step >= get().step ? 1 : -1
      set({ step, direction: dir })
      save(step, get().data)
    },

    nextStep: () => {
      const next = Math.min(get().step + 1, 5)
      set({ step: next, direction: 1 })
      save(next, get().data)
    },

    prevStep: () => {
      const prev = Math.max(get().step - 1, 1)
      set({ step: prev, direction: -1 })
      save(prev, get().data)
    },

    updateData: (partial) => {
      const updated = { ...get().data, ...partial }
      const s = get()
      // The first typing into an ownerless draft stamps the signed-in account.
      const stamp = !s.isEditMode && s.draftOwnerId == null && currentAccount ? { draftOwnerId: currentAccount } : {}
      set({ data: updated, ...stamp })
      save(get().step, updated)
      // The photos go to IndexedDB under the draft's account (D11).
      const now = get()
      const owner = now.draftOwnerId
      if ('photos' in partial && owner && !now.isEditMode && !now.publishedListingId) {
        void saveDraftPhotos(owner, now.publishId, updated.photos)
      }
    },

    setEditMode: (listingId, propertyId) => {
      set({ isEditMode: true, editListingId: listingId, editPropertyId: propertyId })
    },

    startEdit: (listingId, propertyId) => {
      set({
        step: 1,
        direction: 1,
        data: { ...INITIAL_DATA },
        isEditMode: true,
        editListingId: listingId,
        editPropertyId: propertyId,
        publishedListingId: null,
        navigationLocked: false,
        editBaseline: null,
        editExpected: null,
      })
    },

    leaveEdit: () => {
      set({
        ...draftState(loadFromSession()),
        direction: 1,
        isEditMode: false,
        editListingId: null,
        editPropertyId: null,
        publishedListingId: null,
        navigationLocked: false,
        editBaseline: null,
        editExpected: null,
      })
      if (currentAccount) get().adoptDraftFor(currentAccount)
    },

    reset: () => {
      removeSession()
      void clearDraftPhotos()
      set({
        step: 1,
        direction: 1,
        data: { ...INITIAL_DATA },
        isEditMode: false,
        editListingId: null,
        editPropertyId: null,
        publishId: newPublishId(),
        uploadedPhotos: {},
        publishOwnerId: null,
        publishedListingId: null,
        navigationLocked: false,
        // A fresh draft belongs to whoever is signed in on this tab.
        draftOwnerId: currentAccount,
        editBaseline: null,
        editExpected: null,
      })
    },

    recordUploadedPhoto: (fingerprint, result) => {
      set({ uploadedPhotos: { ...get().uploadedPhotos, [fingerprint]: result } })
      save(get().step, get().data)
    },

    persistDraft: () => save(get().step, get().data),

    claimPublishIdentity: (uid) => {
      const owner = get().publishOwnerId
      if (owner && owner !== uid) return get().renewPublishIdentity(uid)
      if (!owner) {
        set({ publishOwnerId: uid })
        save(get().step, get().data)
      }
      return get().publishId
    },

    renewPublishIdentity: (uid) => {
      // Photos uploaded under the old identity live under the old property's
      // name, so they cannot be reused.
      set({ publishId: newPublishId(), uploadedPhotos: {}, publishOwnerId: uid })
      save(get().step, get().data)
      return get().publishId
    },

    markPublished: (listingId) => {
      rememberPublished(get().publishId)
      removeSession()
      void clearDraftPhotos()
      set({ publishedListingId: listingId })
    },
  }
})
