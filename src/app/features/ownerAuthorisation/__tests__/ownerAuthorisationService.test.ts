import { describe, it, expect, vi } from 'vitest'
import { fileKind, fileProblem, OWNER_AUTH_MAX_BYTES, slotPath, submitFile, readPage } from '../ownerAuthorisationService'
import { fileSub, sentDay, sentWhen } from '../ownerAuthorisationWords'

const call = vi.hoisted(() => ({ fn: vi.fn() }))
vi.mock('firebase/functions', () => ({ httpsCallable: () => (...a: unknown[]) => call.fn(...a) }))
vi.mock('@/lib/firebase', () => ({ functions: {}, storage: {} }))

const f = (name: string, type: string, size = 1000) => { const x = new File(['x'], name, { type }); Object.defineProperty(x, 'size', { value: size }); return x }

describe('the file check (the rules and the server check again)', () => {
  it('accepts a PDF and photos, by type or by extension', () => {
    for (const x of [f('a.pdf', 'application/pdf'), f('a.jpg', 'image/jpeg'), f('a.png', 'image/png'), f('a.heic', ''), f('a.pdf', 'application/x-pdf')]) {
      expect(fileProblem(x)).toBeNull()
    }
  })
  it('refuses what is not a photo or a PDF — script-capable types included', () => {
    for (const x of [f('a.svg', 'image/svg+xml'), f('a.html', 'text/html'), f('a.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'), f('a.exe', '')]) {
      expect(fileProblem(x)).toBe('wrong-type')
    }
  })
  it('refuses an empty file and one over the limit; the limit itself passes', () => {
    expect(fileProblem(f('a.pdf', 'application/pdf', 0))).toBe('empty')
    expect(fileProblem(f('a.pdf', 'application/pdf', OWNER_AUTH_MAX_BYTES + 1))).toBe('too-big')
    expect(fileProblem(f('a.pdf', 'application/pdf', OWNER_AUTH_MAX_BYTES))).toBeNull()
  })
  it('tells a PDF from a photo and names the slot as the rules expect', () => {
    expect(fileKind(f('a.pdf', 'application/pdf'))).toBe('pdf')
    expect(fileKind(f('a.jpg', 'image/jpeg'))).toBe('photo')
    expect(slotPath('L1', 'u9', 3)).toBe('ownerAuthorisations/L1/u9-3')
  })
})

describe('what the server says', () => {
  it('readPage keeps only the known shapes; a failure or an odd answer is null, never «missing»', async () => {
    call.fn.mockResolvedValueOnce({ data: { status: 'missing' } })
    expect(await readPage('L1')).toEqual({ status: 'missing' })
    call.fn.mockResolvedValueOnce({ data: { status: 'ready', slot: 2, placeDe: 'de la casa en X', title: 'Casa en X', address: null, photoKey: null, removed: false } })
    expect(await readPage('L1')).toEqual(expect.objectContaining({ status: 'ready', slot: 2, title: 'Casa en X' }))
    call.fn.mockResolvedValueOnce({ data: { status: 'ready' } })
    expect(await readPage('L1')).toBeNull()
    call.fn.mockResolvedValueOnce({ data: 'boom' })
    expect(await readPage('L1')).toBeNull()
    call.fn.mockRejectedValueOnce(new Error('offline'))
    expect(await readPage('L1')).toBeNull()
  })

  it('submitFile shows only the server\'s two known refusals; anything else is the generic line', async () => {
    call.fn.mockRejectedValueOnce(Object.assign(new Error('Ese archivo es muy grande. Prueba con una foto más liviana o un PDF más corto. [400]'), { code: 'functions/invalid-argument' }))
    expect(await submitFile({ listingId: 'L1', slot: 1, name: 'a.pdf' })).toEqual({ ok: false, message: 'Ese archivo es muy grande. Prueba con una foto más liviana o un PDF más corto.' })
    call.fn.mockRejectedValueOnce(new Error('Error: INTERNAL rosa@example.com /ownerAuthorisations/L1'))
    expect(await submitFile({ listingId: 'L1', slot: 1, name: 'a.pdf' })).toEqual({ ok: false, message: 'No pudimos enviarla. Vuelve a intentarlo.' })
    call.fn.mockResolvedValueOnce({ data: { status: 'already' } })
    expect(await submitFile({ listingId: 'L1', slot: 1, name: 'a.pdf' })).toEqual({ ok: true, already: true })
  })
})

describe('words', () => {
  it('sizes and dates read as drawn', () => {
    expect(fileSub('pdf', 1_200_000)).toBe('PDF · 1,2 MB')
    expect(fileSub('photo', 800)).toBe('Foto · 1 KB')
    expect(fileSub('photo', 9_000_000, true)).toBe('Foto · muy pesada')
    const ms = Date.parse('2026-12-11T16:30:00-05:00')
    expect(sentWhen(ms)).toBe('11 de diciembre, 16:30')
    expect(sentDay(ms)).toBe('11 de diciembre')
  })
})
