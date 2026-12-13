// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react'
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

/**
 * Publishing the same draft twice must never make two listings (ADR-043).
 *
 * Measured 2026-11-01: 3 duplicate listings among 91 live. On the website the
 * cause was traced to every attempt minting new ids, and to the draft only
 * being cleared when the success dialog closed.
 *
 * These tests drive the REAL wizard step, the REAL storage and Firestore
 * services, and fake only the network edge (Firestore, the upload-URL
 * function, the photo PUTs), so they hold for whatever the step does inside.
 */

// ── The network edge ─────────────────────────────────────────────────────────

const net = vi.hoisted(() => ({
  docs: new Map<string, Record<string, unknown>>(),
  // Every document path ever written, in order. Deleting does not remove it:
  // a listing that existed for a moment was still a listing.
  written: [] as string[],
  // One entry per atomic write (a setDoc, an updateDoc or a whole transaction).
  commits: [] as string[][],
  puts: [] as string[],
  // A number answers the PUT with that HTTP status.
  putBehaviour: (_url: string, _n: number): 'ok' | 'fail' | 'hang' | number => 'ok',
  urlCalls: 0,
  // When set, getUploadUrl rejects with it.
  urlError: null as unknown,
  // When set, compressing a photo rejects with it.
  compressError: null as unknown,
}))

vi.mock('@/lib/firebase', () => ({ db: { __db: true }, functions: {}, storage: {}, auth: {} }))

vi.mock('firebase/firestore', async (importOriginal) => {
  const real = await importOriginal<typeof import('firebase/firestore')>()
  type Ref = { path: string; id: string }
  const write = (paths: string[], apply: () => void) => {
    apply()
    net.written.push(...paths)
    net.commits.push(paths)
  }
  const snap = (ref: Ref) => ({
    id: ref.id,
    exists: () => net.docs.has(ref.path),
    data: () => net.docs.get(ref.path),
  })
  return {
    ...real,
    serverTimestamp: () => '__ts__',
    doc: (_db: unknown, coll: string, id: string): Ref => ({ path: `${coll}/${id}`, id }),
    getDoc: async (ref: Ref) => snap(ref),
    setDoc: async (ref: Ref, data: Record<string, unknown>) =>
      write([ref.path], () => net.docs.set(ref.path, data)),
    updateDoc: async (ref: Ref, data: Record<string, unknown>) => {
      if (!net.docs.has(ref.path)) throw new Error('not-found')
      write([ref.path], () => net.docs.set(ref.path, { ...net.docs.get(ref.path), ...data }))
    },
    deleteDoc: async (ref: Ref) => { net.docs.delete(ref.path) },
    writeBatch: () => {
      const ops: Array<[Ref, Record<string, unknown>]> = []
      return {
        set: (ref: Ref, data: Record<string, unknown>) => { ops.push([ref, data]) },
        commit: async () =>
          write(ops.map(([r]) => r.path), () => ops.forEach(([r, d]) => net.docs.set(r.path, d))),
      }
    },
    runTransaction: async (_db: unknown, fn: (tx: unknown) => Promise<unknown>) => {
      const ops: Array<[Ref, Record<string, unknown>]> = []
      const tx = {
        get: async (ref: Ref) => snap(ref),
        set: (ref: Ref, data: Record<string, unknown>) => { ops.push([ref, data]); return tx },
      }
      const result = await fn(tx)
      if (ops.length) {
        write(ops.map(([r]) => r.path), () => ops.forEach(([r, d]) => net.docs.set(r.path, d)))
      }
      return result
    },
  }
})

vi.mock('firebase/functions', () => ({
  httpsCallable: (_f: unknown, name: string) => async (req: { entityId: string; fileCount: number }) => {
    if (name !== 'getUploadUrl') return { data: {} }
    net.urlCalls += 1
    if (net.urlError) throw net.urlError
    const call = net.urlCalls
    return {
      data: {
        uploads: Array.from({ length: req.fileCount }, (_, i) => {
          const objectKey = `property-photos/${req.entityId}/${call}-${i}.webp`
          return { objectKey, uploadUrl: `https://r2.test/${objectKey}` }
        }),
      },
    }
  },
}))

vi.mock('browser-image-compression', () => ({
  default: async (file: File, opts?: { onProgress?: (p: number) => void }) => {
    if (net.compressError) throw net.compressError
    opts?.onProgress?.(100)
    return file
  },
}))
vi.mock('@/lib/blurhash', () => ({ generateBlurHash: async () => 'HASH' }))
vi.mock('@/components/ShareFormatModal', () => ({ default: () => null }))
const listingCreatedMock = vi.hoisted(() => vi.fn())
vi.mock('@/lib/analytics', () => ({
  AnalyticsLogger: new Proxy({}, {
    get: (_t, name) => (name === 'listingCreated' ? listingCreatedMock : () => {}),
  }),
}))
const toastMock = vi.hoisted(() => {
  const fn = vi.fn() as ReturnType<typeof vi.fn> & { success: unknown; error: unknown }
  fn.success = vi.fn()
  fn.error = vi.fn()
  return fn
})
vi.mock('sonner', () => ({ toast: toastMock }))

class FakeXHR {
  static count = 0
  status = 200
  upload: { onprogress: ((e: { lengthComputable: boolean; loaded: number; total: number }) => void) | null } = { onprogress: null }
  onload: (() => void) | null = null
  onerror: (() => void) | null = null
  onabort: (() => void) | null = null
  url = ''
  open(_m: string, url: string) { this.url = url }
  setRequestHeader() {}
  abort() { this.onabort?.() }
  send() {
    const n = FakeXHR.count++
    const how = net.putBehaviour(this.url, n)
    if (how === 'hang') return
    setTimeout(() => {
      if (how === 'fail') { this.onerror?.(); return }
      if (typeof how === 'number') { this.status = how; this.onload?.(); return }
      net.puts.push(this.url)
      this.upload.onprogress?.({ lengthComputable: true, loaded: 10, total: 10 })
      this.onload?.()
    }, 0)
  }
}

// ── The wizard ───────────────────────────────────────────────────────────────

import WizardStep5 from '../WizardStep5'
import { useListingFormStore } from '@/stores/listingFormStore'
import { useAuthStore } from '@/stores/authStore'

// What the person reads when publishing fails (owner's catalogue, 2026-11-02).
const OFFLINE = 'No tienes conexión a internet. Conéctate y vuelve a intentarlo.'
const SLOW = 'La conexión está muy lenta. Busca mejor señal y vuelve a intentarlo.'
const SERVER = 'Oqupa no responde en este momento. Vuelve a intentarlo en unos minutos.'
const SESSION = 'Tu sesión se cerró. Vuelve a iniciar sesión y publica de nuevo.'
const NOT_ALLOWED = 'Tu cuenta no puede publicar en este momento. Escríbenos a admin@oqupa.com.'
const PHOTO_UNREADABLE = 'No pudimos abrir una de tus fotos. Cámbiala por otra y vuelve a intentarlo.'
const PHOTO_REFUSED = 'No pudimos subir tus fotos. Vuelve a intentarlo.'
const OTHER = 'Algo salió mal. Verifica tus datos y vuelve a intentarlo.'

function photos(n: number) {
  return Array.from({ length: n }, (_, i) => new File([`img${i}`], `foto${i}.jpg`, { type: 'image/jpeg', lastModified: 1 }))
}

function fillDraft() {
  useListingFormStore.getState().reset()
  useListingFormStore.getState().updateData({
    propertyType: 'terreno',
    operationType: 'venta',
    role: 'owner',
    description: 'Terreno amplio con todos los servicios cerca de la avenida',
    totalAreaInSquareMeters: 200,
    latitude: -5.19,
    longitude: -80.63,
    calle: 'Av. Grau 123',
    distrito: 'Piura',
    provincia: 'Piura',
    departamento: 'Piura',
    amount: 50000,
    currency: 'USD',
    photos: photos(3),
  })
  useListingFormStore.getState().setStep(5)
}

function Where() {
  const loc = useLocation()
  const just = (loc.state as { justPublished?: boolean } | null)?.justPublished === true
  return <div data-testid="where" data-just-published={String(just)}>{loc.pathname}</div>
}

function renderStep(client = new QueryClient()) {
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/app/listings/new']}>
        <Routes>
          <Route path="/app/listings/new" element={<WizardStep5 />} />
          <Route path="*" element={<Where />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

const ids = (coll: string) => new Set(net.written.filter((p) => p.startsWith(`${coll}/`)))
const publishButton = () => screen.getByRole('button', { name: /reintentar|publicar/i })

beforeEach(() => {
  net.docs.clear()
  net.written.length = 0
  net.commits.length = 0
  net.puts.length = 0
  net.urlCalls = 0
  net.putBehaviour = () => 'ok'
  net.urlError = null
  net.compressError = null
  FakeXHR.count = 0
  vi.stubGlobal('XMLHttpRequest', FakeXHR)
  vi.stubGlobal('matchMedia', (q: string) => ({
    matches: false, media: q, addEventListener() {}, removeEventListener() {},
    addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false,
  }))
  toastMock.mockClear()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  localStorage.clear()
  sessionStorage.clear()
  useAuthStore.setState({
    user: {
      id: 'owner-1', email: 'o@x.pe', name: 'Ana', createdAt: new Date('2025-01-01'),
      updatedAt: new Date(), isActive: true, isPhoneVerified: true, isIdentityVerified: false,
      isVerifiedRealtor: false, claimsThisMonth: 0, claimMonth: '2026-11',
      contactInfo: { phoneNumber: '+51999999999' },
    },
  } as never)
  fillDraft()
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

// B2 + B3 (Jerson 2026-11-22): every new listing says which platform
// published it and carries where the publisher came from; listing_created
// names the role, the property type and the district (Firebase only).
describe('WizardStep5 — what a new listing records about its publishing', () => {
  const written = () => [...net.docs.entries()].find(([p]) => p.startsWith('listings/'))![1]

  it('the listing says it was published on the web', async () => {
    renderStep()
    fireEvent.click(publishButton())
    await waitFor(() => expect(ids('listings').size).toBe(1), { timeout: 3000 })
    expect(written().platform).toBe('web')
  })

  it('the listing carries the campaign the publisher arrived from', async () => {
    localStorage.setItem('oqupa_attribution_v1', JSON.stringify({
      first: { source: 'instagram', medium: 'paid_social', campaign: 'oq-own-251201_reel-test_v1', content: null, term: null, clickId: null, referrer: null, landingPath: '/', at: new Date().toISOString() },
      last: { source: 'instagram', medium: 'paid_social', campaign: 'oq-own-251201_reel-test_v1', content: null, term: null, clickId: null, referrer: null, landingPath: '/', at: new Date().toISOString() },
    }))
    renderStep()
    fireEvent.click(publishButton())
    await waitFor(() => expect(ids('listings').size).toBe(1), { timeout: 3000 })
    expect(written().attribution).toMatchObject({
      firstSource: 'instagram', firstMedium: 'paid_social', firstCampaign: 'oq-own-251201_reel-test_v1',
      lastSource: 'instagram',
    })
  })

  it('listing_created names the publisher role, the property type and the district', async () => {
    listingCreatedMock.mockClear()
    useListingFormStore.getState().updateData({ role: 'relative', distrito: 'Veintiséis de Octubre' })
    renderStep()
    fireEvent.click(publishButton())
    await waitFor(() => expect(listingCreatedMock).toHaveBeenCalledTimes(1), { timeout: 3000 })
    expect(listingCreatedMock).toHaveBeenCalledWith('venta', {
      publisherRole: 'relative',
      propertyType: 'terreno',
      district: 'Veintiséis de Octubre',
    })
  })
})

describe('WizardStep5 — publishing never duplicates (ADR-043)', () => {
  it('D10: a new listing is published without agent help, even over an old draft that asked for it', async () => {
    useListingFormStore.getState().updateData({ wantsRealtorHelp: true, maxRealtors: 5 })
    renderStep()
    fireEvent.click(publishButton())
    await waitFor(() => expect(ids('listings').size).toBe(1), { timeout: 3000 })
    const listing = [...net.docs.entries()].find(([p]) => p.startsWith('listings/'))![1]
    expect(listing.wantsRealtorHelp).toBe(false)
    expect(listing.maxRealtors).toBe(3)
  })

  it('a double click writes one property and one listing, together in one commit', async () => {
    renderStep()
    const btn = publishButton()
    fireEvent.click(btn)
    fireEvent.click(btn)
    await waitFor(() => expect(ids('listings').size).toBe(1), { timeout: 3000 })
    await new Promise((r) => setTimeout(r, 50))
    expect(ids('listings').size).toBe(1)
    expect(ids('properties').size).toBe(1)
    // The property and the listing reach the database in ONE atomic write.
    const both = net.commits.filter((c) => c.some((p) => p.startsWith('listings/')))
    expect(both).toHaveLength(1)
    expect(both[0]!.some((p) => p.startsWith('properties/'))).toBe(true)
    // Photos go first, then the save: no property was ever written without them.
    expect(net.commits[0]).toEqual(both[0])
  })

  it('both documents are named from the draft identity', async () => {
    const id = useListingFormStore.getState().publishId
    renderStep()
    fireEvent.click(publishButton())
    await waitFor(() => expect(ids('listings').size).toBe(1), { timeout: 3000 })
    expect([...ids('listings')]).toEqual([`listings/listing_${id}`])
    expect([...ids('properties')]).toEqual([`properties/property_${id}`])
  })

  it('a retry after an error reuses the same documents and skips photos already uploaded', async () => {
    // The third photo fails on the first attempt only.
    net.putBehaviour = (url, n) => (n === 2 && url.endsWith('-2.webp') ? 'fail' : 'ok')
    renderStep()
    fireEvent.click(publishButton())
    await waitFor(() => expect(net.urlCalls).toBe(1))
    await waitFor(() => expect((publishButton() as HTMLButtonElement).disabled).toBe(false), { timeout: 3000 })
    expect(ids('listings').size).toBe(0)
    expect(net.puts).toHaveLength(2)

    fireEvent.click(publishButton())
    await waitFor(() => expect(ids('listings').size).toBe(1), { timeout: 3000 })
    expect(ids('properties').size).toBe(1)
    // Only the photo that failed was sent again.
    expect(net.puts).toHaveLength(3)
    const listing = [...net.docs.entries()].find(([p]) => p.startsWith('listings/'))![1]
    expect((listing.media as { photoKeys: string[] }).photoKeys).toHaveLength(3)
  })

  it('a failed upload tells the person, in Spanish, what went wrong — never about duplicates', async () => {
    net.putBehaviour = () => 'fail'
    renderStep()
    fireEvent.click(publishButton())
    expect(await screen.findByText(SLOW, {}, { timeout: 3000 })).toBeTruthy()
    expect(screen.getByRole('button', { name: /reintentar/i })).toBeTruthy()
    expect(document.body.textContent).not.toMatch(/upload|failed|error al/i)
  })

  it('a retry after a time-out writes one listing, and the person reads Spanish', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    net.putBehaviour = (_url, n) => (n === 0 ? 'hang' : 'ok')
    renderStep()
    fireEvent.click(publishButton())
    await act(async () => { await vi.advanceTimersByTimeAsync(31000) })
    expect(await screen.findByText(SLOW)).toBeTruthy()
    expect(document.body.textContent).not.toMatch(/timed out|failed|error/i)

    fireEvent.click(screen.getByRole('button', { name: /reintentar|publicar/i }))
    await act(async () => { await vi.advanceTimersByTimeAsync(2000) })
    await waitFor(() => expect(ids('listings').size).toBe(1))
    expect(ids('properties').size).toBe(1)
  })

  it('a save that fails is retried onto the same documents', async () => {
    let failSave = true
    const realRun = (await import('firebase/firestore')).runTransaction as unknown as (...a: unknown[]) => Promise<unknown>
    const fs = await import('firebase/firestore')
    vi.spyOn(fs, 'runTransaction').mockImplementation((async (...args: unknown[]) => {
      if (failSave) { failSave = false; throw new Error('unavailable') }
      return realRun(...args)
    }) as never)
    renderStep()
    fireEvent.click(publishButton())
    expect(await screen.findByText(OTHER, {}, { timeout: 3000 })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /reintentar|publicar/i }))
    await waitFor(() => expect(ids('listings').size).toBe(1), { timeout: 3000 })
    expect(ids('properties').size).toBe(1)
    // The photos were not sent twice.
    expect(net.puts).toHaveLength(3)
  })

  it('after success the draft is gone at once, nothing can publish again, and the person lands on the listing', async () => {
    const id = useListingFormStore.getState().publishId
    renderStep()
    fireEvent.click(publishButton())
    await waitFor(() => expect(ids('listings').size).toBe(1), { timeout: 3000 })
    // Cleared the moment the write succeeded — not when a dialog closes.
    expect(localStorage.getItem('oqupa-listing-form')).toBeNull()
    expect((await screen.findAllByText('¡PUBLICADO!', {}, { timeout: 2000 })).length).toBeGreaterThan(0)
    await waitFor(() =>
      expect(screen.getByTestId('where').textContent).toBe(`/property/listing_${id}`), { timeout: 3000 })
    expect(ids('listings').size).toBe(1)
    // D13: it opens with the share prompt.
    expect(screen.getByTestId('where').getAttribute('data-just-published')).toBe('true')
  })

  it('once saved, the button cannot be clicked again', async () => {
    renderStep()
    const btn = publishButton() as HTMLButtonElement
    fireEvent.click(btn)
    await waitFor(() => expect(ids('listings').size).toBe(1), { timeout: 3000 })
    await waitFor(() => expect(btn.getAttribute('data-status')).toBe('done'))
    expect(btn.getAttribute('aria-disabled')).toBe('true')
    fireEvent.click(btn)
    fireEvent.submit(btn.closest('form')!)
    await new Promise((r) => setTimeout(r, 100))
    expect(net.commits.filter((c) => c.some((p) => p.startsWith('listings/')))).toHaveLength(1)
  })

  it('a wizard reopened on an already-published draft does not publish it again, nor jump to it', async () => {
    useListingFormStore.getState().markPublished('listing_already')
    renderStep()
    fireEvent.submit(document.querySelector('form')!)
    // Longer than the full-bar + "¡PUBLICADO!" sequence (300 + 600 ms).
    await new Promise((r) => setTimeout(r, 1500))
    expect(net.commits).toHaveLength(0)
    expect(screen.queryByTestId('where')).toBeNull()
    expect(screen.queryByText('¡PUBLICADO!')).toBeNull()
  })

  it('warns before leaving only while publishing', async () => {
    net.putBehaviour = () => 'hang'
    const added = vi.spyOn(window, 'addEventListener')
    const removed = vi.spyOn(window, 'removeEventListener')
    const before = added.mock.calls.filter(([t]) => t === 'beforeunload').length
    renderStep()
    expect(added.mock.calls.filter(([t]) => t === 'beforeunload').length).toBe(before)
    fireEvent.click(publishButton())
    await waitFor(() =>
      expect(added.mock.calls.filter(([t]) => t === 'beforeunload').length).toBe(before + 1))
    const unloads = added.mock.calls.filter(([t]) => t === 'beforeunload')
    const handler = unloads[unloads.length - 1]![1] as (e: Event) => void
    const e = new Event('beforeunload', { cancelable: true })
    handler(e)
    expect(e.defaultPrevented).toBe(true)
    expect(removed.mock.calls.some(([t, h]) => t === 'beforeunload' && h === handler)).toBe(false)
  })

  it('the error is announced: the message is an alert', async () => {
    net.putBehaviour = () => 'fail'
    renderStep()
    fireEvent.click(publishButton())
    const alert = await screen.findByRole('alert', {}, { timeout: 3000 })
    expect(alert.textContent).toBe(SLOW)
  })
})

describe('WizardStep5 — a save that lands after its time limit', () => {
  async function lateFirstSave() {
    const fs = await import('firebase/firestore')
    const realRun = fs.runTransaction as unknown as (...a: unknown[]) => Promise<unknown>
    let first = true
    vi.spyOn(fs, 'runTransaction').mockImplementation(((...args: unknown[]) => {
      if (!first) return realRun(...args)
      first = false
      // Lands 25 s later — after the wizard gave up at 20 s.
      return new Promise((r) => setTimeout(r, 25000)).then(() => realRun(...args))
    }) as never)
  }

  it('unchanged draft: the retry is a normal success on the one listing', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    await lateFirstSave()
    const id = useListingFormStore.getState().publishId
    renderStep()
    fireEvent.click(publishButton())
    await act(async () => { await vi.advanceTimersByTimeAsync(21000) })
    expect(await screen.findByText(SLOW)).toBeTruthy()
    await act(async () => { await vi.advanceTimersByTimeAsync(5000) })
    expect(ids('listings').size).toBe(1) // the late save landed

    fireEvent.click(publishButton())
    await act(async () => { await vi.advanceTimersByTimeAsync(2000) })
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe(`/property/listing_${id}`))
    expect(net.commits.filter((c) => c.some((p) => p.startsWith('listings/')))).toHaveLength(1)
    expect(toastMock).not.toHaveBeenCalled()
  })

  it('draft changed after the late save: lands on the existing listing and says so honestly', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    await lateFirstSave()
    const id = useListingFormStore.getState().publishId
    renderStep()
    fireEvent.click(publishButton())
    await act(async () => { await vi.advanceTimersByTimeAsync(21000) })
    expect(await screen.findByText(SLOW)).toBeTruthy()
    await act(async () => { await vi.advanceTimersByTimeAsync(5000) })
    expect(ids('listings').size).toBe(1)

    act(() => {
      useListingFormStore.getState().updateData({
        description: 'Terreno amplio, ahora con una descripción corregida y más larga',
      })
    })
    fireEvent.click(publishButton())
    await act(async () => { await vi.advanceTimersByTimeAsync(2000) })
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe(`/property/listing_${id}`))
    expect(toastMock).toHaveBeenCalledWith(
      'Tu anuncio ya se había publicado. Puedes editarlo aquí.',
      expect.objectContaining({ action: expect.objectContaining({ label: expect.any(String) }) }),
    )
    // Not presented as a fresh save.
    expect(screen.queryByText('¡PUBLICADO!')).toBeNull()
    expect(net.commits.filter((c) => c.some((p) => p.startsWith('listings/')))).toHaveLength(1)
  })
})

describe('WizardStep5 — blocked storage', () => {
  function blockStorage() {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('no', 'SecurityError') })
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => { throw new DOMException('no', 'SecurityError') })
  }

  it('publishing still succeeds and lands on the listing — no false error', async () => {
    blockStorage()
    const id = useListingFormStore.getState().publishId
    renderStep()
    fireEvent.click(publishButton())
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe(`/property/listing_${id}`), { timeout: 3000 })
    expect(ids('listings').size).toBe(1)
  })

  it('if the identity could not be stored, leaving stays guarded after an error too', async () => {
    blockStorage()
    net.putBehaviour = () => 'fail'
    const added = vi.spyOn(window, 'addEventListener')
    const removed = vi.spyOn(window, 'removeEventListener')
    renderStep()
    fireEvent.click(publishButton())
    expect(await screen.findByText(SLOW, {}, { timeout: 3000 })).toBeTruthy()
    const handlers = added.mock.calls.filter(([t]) => t === 'beforeunload').map(([, h]) => h)
    const active = handlers.filter((h) => !removed.mock.calls.some(([t, r]) => t === 'beforeunload' && r === h))
    expect(active.length).toBeGreaterThan(0)
  })

  it('when the identity WAS stored, the guard ends with the error', async () => {
    net.putBehaviour = () => 'fail'
    const added = vi.spyOn(window, 'addEventListener')
    const removed = vi.spyOn(window, 'removeEventListener')
    renderStep()
    fireEvent.click(publishButton())
    expect(await screen.findByText(SLOW, {}, { timeout: 3000 })).toBeTruthy()
    // The guard is removed just after the error renders; on a slow runner that is a tick later, so wait for it.
    await waitFor(() => {
      const handlers = added.mock.calls.filter(([t]) => t === 'beforeunload').map(([, h]) => h)
      const active = handlers.filter((h) => !removed.mock.calls.some(([t, r]) => t === 'beforeunload' && r === h))
      expect(active).toHaveLength(0)
    }, { timeout: 3000 })
  })
})

describe('WizardStep5 — a draft left by another account', () => {
  it('a draft claimed by another account is published under a fresh identity', async () => {
    const old = useListingFormStore.getState().claimPublishIdentity('someone-else')
    renderStep()
    fireEvent.click(publishButton())
    await waitFor(() => expect(ids('listings').size).toBe(1), { timeout: 3000 })
    expect([...ids('listings')][0]).not.toBe(`listings/listing_${old}`)
  })

  it('ids already taken by another account: a fresh identity and one automatic retry, no error shown', async () => {
    const id = useListingFormStore.getState().publishId
    net.docs.set(`listings/listing_${id}`, { ownerId: 'someone-else' })
    renderStep()
    fireEvent.click(publishButton())
    await waitFor(() => expect(screen.getByTestId('where')).toBeTruthy(), { timeout: 3000 })
    const mine = [...net.docs.entries()].filter(([p, d]) => p.startsWith('listings/') && d.ownerId === 'owner-1')
    expect(mine).toHaveLength(1)
    expect(mine[0]![0]).not.toBe(`listings/listing_${id}`)
    expect(screen.queryByText(SLOW)).toBeNull()
  })
})

// ── Each cause gets its own sentence (owner's decision, 2026-11-02) ──────────

describe('WizardStep5 — a failed publish says what went wrong', () => {
  const coded = (code: string, message = code) => Object.assign(new Error(message), { code })

  async function failSaveWith(err: unknown) {
    const fs = await import('firebase/firestore')
    vi.spyOn(fs, 'runTransaction').mockRejectedValue(err as never)
  }

  async function publishAndRead() {
    renderStep()
    fireEvent.click(publishButton())
    const alert = await screen.findByRole('alert', {}, { timeout: 3000 })
    return alert.textContent
  }

  it('no internet: the photos cannot leave while offline', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    net.putBehaviour = () => 'fail'
    expect(await publishAndRead()).toBe(OFFLINE)
  })

  it('too slow: a photo that never finishes', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    net.putBehaviour = () => 'hang'
    renderStep()
    fireEvent.click(publishButton())
    await act(async () => { await vi.advanceTimersByTimeAsync(31000) })
    expect((await screen.findByRole('alert')).textContent).toBe(SLOW)
  })

  it('server unavailable: photo storage answers 503', async () => {
    net.putBehaviour = () => 503
    expect(await publishAndRead()).toBe(SERVER)
  })

  it('server unavailable: the database is unavailable', async () => {
    await failSaveWith(coded('unavailable'))
    expect(await publishAndRead()).toBe(SERVER)
  })

  it('session gone: the upload-URL function says unauthenticated', async () => {
    net.urlError = coded('functions/unauthenticated', 'Must be logged in')
    expect(await publishAndRead()).toBe(SESSION)
  })

  it('session gone: the database refuses after the account was signed out', async () => {
    const { auth } = await import('@/lib/firebase')
    const was = auth.currentUser
    ;(auth as { currentUser: unknown }).currentUser = null
    try {
      await failSaveWith(coded('permission-denied'))
      expect(await publishAndRead()).toBe(SESSION)
    } finally {
      ;(auth as { currentUser: unknown }).currentUser = was
    }
  })

  it('not allowed: the database refuses a signed-in account', async () => {
    await failSaveWith(coded('permission-denied'))
    expect(await publishAndRead()).toBe(NOT_ALLOWED)
  })

  it('a photo that cannot be opened', async () => {
    net.compressError = new Error('The file given is not an image')
    expect(await publishAndRead()).toBe(PHOTO_UNREADABLE)
  })

  it('photo storage refuses the upload (4xx)', async () => {
    net.putBehaviour = () => 403
    expect(await publishAndRead()).toBe(PHOTO_REFUSED)
  })

  it('anything else: the general sentence', async () => {
    await failSaveWith(new Error('something nobody expected'))
    expect(await publishAndRead()).toBe(OTHER)
  })

  it('no message ever mentions duplication', async () => {
    net.putBehaviour = () => 'fail'
    await publishAndRead()
    expect(document.body.textContent).not.toMatch(/duplic/i)
  })
})

// Hostile review 2026-11-02 #4: agent help belongs to the Mis Propiedades
// card now (ADR-043 D10). Saving an edit must neither check it (an older
// listing over the old limit failed silently) nor write it.
describe('WizardStep5 — saving an edit leaves agent help alone (review #4)', () => {
  it('an older listing with maxRealtors 9 saves, and agent help is not rewritten', async () => {
    net.docs.set('listings/L1', { ownerId: 'owner-1', wantsRealtorHelp: true, maxRealtors: 9, currentClaimsCount: 2 })
    net.docs.set('properties/P1', { listedByUserId: 'owner-1' })
    const s = useListingFormStore.getState()
    s.startEdit('L1', 'P1')
    s.updateData({
      propertyType: 'terreno', operationType: 'venta', role: 'owner',
      description: 'Terreno amplio con todos los servicios cerca de la avenida',
      totalAreaInSquareMeters: 200, latitude: -5.19, longitude: -80.63, calle: 'Av. Grau 123',
      distrito: 'Piura', provincia: 'Piura', departamento: 'Piura', amount: 60000, currency: 'USD',
      existingPhotoUrls: ['property-photos/P1/1-0.webp'], originalExistingPhotoUrls: ['property-photos/P1/1-0.webp'],
      // What the form loaded may be stale: the owner changed agent help on
      // the card meanwhile. The save must not write this back.
      wantsRealtorHelp: false, maxRealtors: 3,
    })
    s.markEditBaseline()
    s.setStep(5)
    renderStep()
    fireEvent.click(screen.getByRole('button', { name: /guardar cambios/i }))
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/app'), { timeout: 3000 })
    const listing = net.docs.get('listings/L1')!
    expect(listing.price).toEqual({ amount: 60000, currency: 'USD' })
    expect(listing.wantsRealtorHelp).toBe(true)
    expect(listing.maxRealtors).toBe(9)
    const lastListingWrite = net.commits.filter((c) => c.includes('listings/L1')).length
    expect(lastListingWrite).toBeGreaterThan(0)
  })
})

// After publishing or saving an edit, the owner's cards, the explore map +
// list (every tab) and the listing page refetch from the server (2026-11-02).
describe('WizardStep5 — the screens that show listings refresh', () => {
  const KEYS = [
    ['owner cards', ['listings', 'user', 'owner-1', 'withProperties']],
    ['explore, Todos', ['listings', 'explore', undefined]],
    ['explore, Venta', ['listings', 'explore', 'venta']],
    ['explore, Alquiler', ['listings', 'explore', 'alquiler']],
  ] as const

  function seededClient() {
    const client = new QueryClient()
    for (const [, key] of KEYS) client.setQueryData([...key], [])
    return client
  }

  it('publishing a new listing', async () => {
    const client = seededClient()
    renderStep(client)
    fireEvent.click(publishButton())
    await waitFor(() => expect(ids('listings').size).toBe(1), { timeout: 3000 })
    await waitFor(() => {
      for (const [name, key] of KEYS) expect([name, client.getQueryState([...key])?.isInvalidated]).toEqual([name, true])
    })
  })

  it('saving an edit', async () => {
    net.docs.set('listings/L1', { ownerId: 'owner-1', wantsRealtorHelp: false, maxRealtors: 3, currentClaimsCount: 0 })
    net.docs.set('properties/P1', { listedByUserId: 'owner-1' })
    const s = useListingFormStore.getState()
    s.startEdit('L1', 'P1')
    s.updateData({
      propertyType: 'terreno', operationType: 'venta', role: 'owner',
      description: 'Terreno amplio con todos los servicios cerca de la avenida',
      totalAreaInSquareMeters: 200, latitude: -5.19, longitude: -80.63, calle: 'Av. Grau 123',
      distrito: 'Piura', provincia: 'Piura', departamento: 'Piura', amount: 60000, currency: 'USD',
      existingPhotoUrls: ['property-photos/P1/1-0.webp'], originalExistingPhotoUrls: ['property-photos/P1/1-0.webp'],
    })
    s.markEditBaseline()
    s.setStep(5)
    const client = seededClient()
    client.setQueryData(['listings', 'detail', 'L1'], null)
    renderStep(client)
    fireEvent.click(screen.getByRole('button', { name: /guardar cambios/i }))
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/app'), { timeout: 3000 })
    for (const [name, key] of KEYS) expect([name, client.getQueryState([...key])?.isInvalidated]).toEqual([name, true])
    expect(client.getQueryState(['listings', 'detail', 'L1'])?.isInvalidated).toBe(true)
  })
})
