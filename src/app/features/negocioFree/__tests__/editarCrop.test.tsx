// @vitest-environment jsdom
// PRO-14 (F56–F59) — Editar página while `webNegocioFree` is on: a chosen
// logo or cover opens the crop window first; a cover under 1200 px says «Esta
// foto es pequeña» and offers only ELEGIR OTRA; a cover that did not upload
// leaves the page as it was and the toast offers REINTENTAR. Off: as before.
import { describe, it, expect, vi, beforeAll, afterAll, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup, configure } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

const state = vi.hoisted(() => ({ switches: {} as Record<string, boolean> }))
const svc = vi.hoisted(() => ({ updateProfile: vi.fn(), uploadPageImage: vi.fn(), readPageStats: vi.fn(), recordPageVisit: vi.fn() }))
const crop = vi.hoisted(() => ({ openPhoto: vi.fn(), renderCrop: vi.fn() }))
vi.mock('@/app/features/tuPagina/services/tuPaginaService', () => svc)
vi.mock('@/app/features/companyPages/services/publicPagesService', () => ({ publicPagesService: { getListingsByIds: vi.fn().mockResolvedValue([]) } }))
vi.mock('@/lib/capabilitySwitches', () => ({
  useCapabilitySwitchState: (n: string) => state.switches[n] === true,
  useCapabilitySwitch: (n: string) => state.switches[n] === true,
}))
vi.mock('@/app/features/account/accountContext', () => ({
  useAccountContext: () => ({ on: true, ctx: { kind: 'member', inmId: 'inmA', inmName: 'Sol del Norte', role: 'admin' }, settled: true, ready: true }),
}))
vi.mock('@/app/features/profilePhoto/cropImage', () => ({ openPhoto: (...a: unknown[]) => crop.openPhoto(...a), renderCrop: (...a: unknown[]) => crop.renderCrop(...a), OUTPUT_SIZE: 400 }))
vi.mock('@/hooks/useMediaQuery', () => ({ useMediaQuery: () => false, useIsDesktop: () => true }))

import { EditarForm } from '@/app/features/tuPagina/pages/EditarPaginaPage'
import { ToastProvider } from '@/app/components/ui/Toast'

HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) { this.setAttribute('open', '') }
HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) { this.removeAttribute('open') }

const COMPANY = {
  id: 'inmA', name: 'Sol del Norte', slug: 'sol-del-norte', about: 'Desde 2014.', logoKey: null, coverKey: 'company/old-cover.webp',
  districts: ['PE200101'], whatsapp: '51900000104', rucVerified: true, sinceYear: 2026,
  vitrina: { on: true, show: 'todas' as const, seconds: 12 },
}
const FEED = { public: true, slug: 'sol-del-norte', shortCode: 'abc2def', listingIds: [], listingCount: 2, vitrinaIds: [], extras: true }

const editar = () => render(
  <MemoryRouter><ToastProvider><EditarForm inmId="inmA" company={COMPANY} feed={FEED} onSaved={() => {}} photos={[]} /></ToastProvider></MemoryRouter>,
)
const choose = (label: string) => fireEvent.change(screen.getByLabelText(label), { target: { files: [new File(['x'], 'p.jpg', { type: 'image/jpeg' })] } })
const opened = (w: number, h: number) => ({ url: 'blob:opened', img: {} as HTMLImageElement, size: { w, h } })

// The crop window opens after the picture is read (async). Its wait is the library's 1 s by default, which a
// busy machine (the whole suite on 4 workers) can pass; the setup says how long it may take.
beforeAll(() => configure({ asyncUtilTimeout: 6000 }))
afterAll(() => configure({ asyncUtilTimeout: 1000 }))

beforeEach(() => {
  state.switches = { webNegocioFree: true }
  vi.clearAllMocks()
  svc.uploadPageImage.mockResolvedValue('company/new.webp')
  crop.renderCrop.mockResolvedValue(new Blob(['c'], { type: 'image/webp' }))
  let n = 0
  URL.createObjectURL = vi.fn(() => `blob:local-${++n}`)
  URL.revokeObjectURL = vi.fn()
})
afterEach(cleanup)

describe('the cover', () => {
  it('opens the crop window; Usar esta portada uploads a 3:1 crop', async () => {
    crop.openPhoto.mockResolvedValue(opened(2400, 1600))
    editar()
    choose('Cambiar portada')
    expect(await screen.findByRole('heading', { name: 'Tu portada' })).toBeTruthy()
    expect(screen.getByText('Arrastra para moverla. En tu página se ve así de ancha.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Usar esta portada' }))
    await waitFor(() => expect(svc.uploadPageImage).toHaveBeenCalledTimes(1))
    const out = crop.renderCrop.mock.calls[0]![2] as { w: number; h: number }
    expect(out.w / out.h).toBeCloseTo(3, 1)
    expect(out.w).toBeLessThanOrEqual(1800)
    expect((svc.uploadPageImage.mock.calls[0]![1] as File).type).toBe('image/webp')
  })

  it('under 1200 px wide: «Esta foto es pequeña», ELEGIR OTRA or Cancelar, nothing uploaded', async () => {
    crop.openPhoto.mockResolvedValue(opened(1000, 800))
    editar()
    choose('Cambiar portada')
    expect(await screen.findByText('Esta foto es pequeña')).toBeTruthy()
    expect(screen.getByText('Se vería borrosa. Usa una de al menos 1200 px de ancho.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Usar esta portada' })).toBeNull()
    expect(await screen.findByRole('button', { name: 'Elegir otra' })).toBeTruthy()
    fireEvent.click(await screen.findByRole('button', { name: 'Cancelar' }))
    expect(svc.uploadPageImage).not.toHaveBeenCalled()
  })

  it('did not upload: the old cover stays, the toast offers Reintentar, which sends the same crop', async () => {
    crop.openPhoto.mockResolvedValue(opened(2400, 1600))
    svc.uploadPageImage.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce('company/new.webp')
    editar()
    choose('Cambiar portada')
    fireEvent.click(await screen.findByRole('button', { name: 'Usar esta portada' }))
    expect(await screen.findByText('No se subió tu portada. Revisa tu conexión.')).toBeTruthy()
    const first = svc.uploadPageImage.mock.calls[0]![1]
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    await waitFor(() => expect(svc.uploadPageImage).toHaveBeenCalledTimes(2))
    expect(svc.uploadPageImage.mock.calls[1]![1]).toBe(first)
  })

  it('wide but too short for a 1200 px band: small too', async () => {
    crop.openPhoto.mockResolvedValue(opened(3000, 300))
    editar()
    choose('Cambiar portada')
    expect(await screen.findByText('Esta foto es pequeña')).toBeTruthy()
  })

  it('the zoom never cuts the cover below 1200 px of the photo', async () => {
    crop.openPhoto.mockResolvedValue(opened(1500, 1000))
    editar()
    choose('Cambiar portada')
    await screen.findByRole('heading', { name: 'Tu portada' })
    expect(Number(screen.getByRole('slider').getAttribute('max'))).toBeCloseTo(1.25, 2)
  })

  it('a failed upload lets its picture go; choosing again closes the old Reintentar', async () => {
    crop.openPhoto.mockResolvedValue(opened(2400, 1600))
    svc.uploadPageImage.mockRejectedValueOnce(new Error('offline'))
    editar()
    choose('Cambiar portada')
    fireEvent.click(await screen.findByRole('button', { name: 'Usar esta portada' }))
    expect(await screen.findByRole('button', { name: 'Reintentar' })).toBeTruthy()
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:local-1')
    choose('Cambiar portada')
    await screen.findByRole('heading', { name: 'Tu portada' })
    expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull()
  })
})

describe('the logo', () => {
  it('opens the logo crop: a square, Usar este logo, 400 px', async () => {
    crop.openPhoto.mockResolvedValue(opened(800, 600))
    editar()
    choose('Cambiar logo')
    expect(await screen.findByRole('heading', { name: 'Tu logo' })).toBeTruthy()
    expect(screen.getByText('Se ve cuadrado, con las esquinas redondeadas.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Usar este logo' }))
    await waitFor(() => expect(svc.uploadPageImage).toHaveBeenCalledTimes(1))
    expect(crop.renderCrop.mock.calls[0]![2]).toEqual({ w: 400, h: 400 })
  })
  it('a small logo is not refused', async () => {
    crop.openPhoto.mockResolvedValue(opened(300, 300))
    editar()
    choose('Cambiar logo')
    expect(await screen.findByRole('button', { name: 'Usar este logo' })).toBeTruthy()
    expect(screen.queryByText('Esta foto es pequeña')).toBeNull()
  })
})

describe('switch off (production)', () => {
  it('the file uploads at once, as before, with no crop window', async () => {
    state.switches = {}
    editar()
    choose('Cambiar portada')
    await waitFor(() => expect(svc.uploadPageImage).toHaveBeenCalledTimes(1))
    expect(crop.openPhoto).not.toHaveBeenCalled()
    expect(screen.queryByRole('heading', { name: 'Tu portada' })).toBeNull()
  })
})
