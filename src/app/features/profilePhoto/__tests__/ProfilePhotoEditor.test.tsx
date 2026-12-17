// @vitest-environment jsdom
// PRO-12 — the photo row as drawn: CAMBIAR FOTO / AGREGAR FOTO, its menu
// (w-photo-menu), the crop (w-photo-crop, m-w-photo-crop-ios), the ring while
// it uploads (w-photo-uploading), the red line with Reintentar (w-photo-failed),
// «Tu foto cambió» (w-photo-done) and Quitar with Deshacer (w-photo-removed).
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor, act } from '@testing-library/react'
import type { ProfilePhotoGateway } from '../profilePhotoController'

const h = vi.hoisted(() => ({
  toast: Object.assign(vi.fn(), { success: vi.fn(() => 'toast-1'), error: vi.fn(), dismiss: vi.fn() }),
  open: vi.fn(),
  render: vi.fn(),
  coarse: false,
  narrow: false,
}))
vi.mock('sonner', () => ({ toast: h.toast }))
vi.mock('../cropImage', () => ({ openPhoto: h.open, renderCrop: h.render, OUTPUT_SIZE: 400 }))

const { default: ProfilePhotoEditor } = await import('../ProfilePhotoEditor')

function gw(over: Partial<ProfilePhotoGateway> = {}): ProfilePhotoGateway {
  return {
    upload: vi.fn(async () => ({ key: 'user-photos/u1/2.webp' })),
    save: vi.fn(async () => true),
    restore: vi.fn(async () => true),
    remove: vi.fn(async () => true),
    ...over,
  }
}
const file = () => new File(['x'], 'me.jpg', { type: 'image/jpeg' })

beforeEach(() => {
  h.coarse = false
  h.narrow = false
  window.matchMedia = ((q: string) => ({
    matches: q.includes('coarse') ? h.coarse : q.includes('max-width') ? h.narrow : false,
    media: q, addEventListener() {}, removeEventListener() {},
  })) as never
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.setAttribute('open', '') }
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.removeAttribute('open') }
  globalThis.URL.createObjectURL = vi.fn(() => 'blob:preview')
  globalThis.URL.revokeObjectURL = vi.fn()
  h.open.mockResolvedValue({ url: 'blob:opened', img: {} as HTMLImageElement, size: { w: 800, h: 600 } })
  h.render.mockResolvedValue(new Blob(['c'], { type: 'image/webp' }))
  h.toast.mockClear(); h.toast.success.mockClear(); h.toast.dismiss.mockClear()
})
afterEach(cleanup)

async function chooseAndCrop() {
  fireEvent.change(screen.getByTestId('photo-upload-input'), { target: { files: [file()] } })
  // The crop opens after the file is read; under full-suite load that can take
  // more than findBy's default second (flaked 2026-12-17).
  await screen.findByText('Usar esta foto', {}, { timeout: 5000 })
}

describe('ProfilePhotoEditor', () => {
  it('with a photo: CAMBIAR FOTO, Quitar and the drawn line', () => {
    render(<ProfilePhotoEditor name="Carmen Silva" photoKey="user-photos/u1/1.webp" gateway={gw()} />)
    expect(screen.getByRole('button', { name: /Cambiar foto/ })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Quitar' })).toBeTruthy()
    expect(screen.getByText('JPG o PNG. Se ve redonda en todo Oqupa.')).toBeTruthy()
    expect(screen.getByTestId('photo-image').getAttribute('src')).toContain('user-photos/u1/1.webp')
  })

  it('without a photo: the initials and AGREGAR FOTO, no Quitar', () => {
    render(<ProfilePhotoEditor name="Carmen Silva" photoKey={null} gateway={gw()} />)
    expect(screen.getByTestId('photo-initials').textContent).toBe('CS')
    expect(screen.getByRole('button', { name: /Agregar foto/ })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Quitar' })).toBeNull()
  })

  it('on a computer the menu offers Subir una foto, from the computer', () => {
    render(<ProfilePhotoEditor name="Carmen Silva" photoKey={null} gateway={gw()} />)
    fireEvent.click(screen.getByRole('button', { name: /Agregar foto/ }))
    expect(screen.getByRole('menuitem', { name: /Subir una foto/ }).textContent).toContain('Desde tu computadora')
    // The computer's camera window is not drawn yet.
    expect(screen.queryByRole('menuitem', { name: /Tomar una foto/ })).toBeNull()
  })

  it('on a phone it also offers Tomar una foto, with the phone\'s camera', () => {
    h.coarse = true
    render(<ProfilePhotoEditor name="Carmen Silva" photoKey={null} gateway={gw()} />)
    fireEvent.click(screen.getByRole('button', { name: /Agregar foto/ }))
    expect(screen.getByRole('menuitem', { name: /Subir una foto/ }).textContent).toContain('Desde tu celular')
    expect(screen.getByRole('menuitem', { name: /Tomar una foto/ }).textContent).toContain('Con la cámara de tu celular')
    expect(screen.getByTestId('photo-camera-input').getAttribute('capture')).toBe('user')
  })

  it('a chosen photo opens «Tu foto» with the zoom bar on a computer', async () => {
    render(<ProfilePhotoEditor name="Carmen Silva" photoKey={null} gateway={gw()} />)
    await chooseAndCrop()
    expect(screen.getByText('Arrastra para moverla y usa la barra para acercar.')).toBeTruthy()
    expect(screen.getByRole('slider', { name: 'Acercar' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Elegir otra' })).toBeTruthy()
  })

  it('on a phone the crop is the whole screen: Cancelar, two fingers, no bar', async () => {
    h.narrow = true
    h.coarse = true
    render(<ProfilePhotoEditor name="Carmen Silva" photoKey={null} gateway={gw()} />)
    await chooseAndCrop()
    expect(screen.getByText('Mueve y acerca con dos dedos.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Cancelar' })).toBeTruthy()
    expect(screen.queryByRole('slider')).toBeNull()
  })

  it('Usar esta foto uploads under the ring, then «Tu foto cambió»', async () => {
    let finish!: (v: { key: string }) => void
    const g = gw({ upload: vi.fn(() => new Promise<{ key: string }>((r) => { finish = r })) })
    const saved = vi.fn()
    const busy = vi.fn()
    render(<ProfilePhotoEditor name="Carmen Silva" photoKey="user-photos/u1/1.webp" gateway={g} onSaved={saved} onBusyChange={busy} />)
    await chooseAndCrop()
    fireEvent.click(screen.getByRole('button', { name: 'Usar esta foto' }))
    await screen.findByText('Subiendo tu foto…')
    expect(screen.getByRole('progressbar')).toBeTruthy()
    expect(screen.getByTestId('photo-image').getAttribute('src')).toBe('blob:preview')
    // As drawn, the row stays; it does nothing until the photo is up.
    const change = screen.getByRole('button', { name: /Cambiar foto/ })
    expect(change.getAttribute('aria-disabled')).toBe('true')
    fireEvent.click(change)
    expect(screen.queryByRole('menu')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Quitar' }))
    expect(g.remove).not.toHaveBeenCalled()
    expect(busy).toHaveBeenLastCalledWith(true)
    await act(async () => { finish({ key: 'user-photos/u1/2.webp' }) })
    await waitFor(() => expect(h.toast.success).toHaveBeenCalledWith('Tu foto cambió', expect.anything()))
    expect(saved).toHaveBeenCalledWith('user-photos/u1/2.webp')
    expect(screen.queryByRole('progressbar')).toBeNull()
    expect(busy).toHaveBeenLastCalledWith(false)
  })

  it('a failed upload: the old photo back, the red line and Reintentar', async () => {
    const upload = vi.fn()
      .mockResolvedValueOnce({ problem: 'notUploaded' })
      .mockResolvedValueOnce({ key: 'user-photos/u1/3.webp' })
    const saved = vi.fn()
    render(<ProfilePhotoEditor name="Carmen Silva" photoKey="user-photos/u1/1.webp" gateway={gw({ upload })} onSaved={saved} />)
    await chooseAndCrop()
    fireEvent.click(screen.getByRole('button', { name: 'Usar esta foto' }))
    await screen.findByText('No se subió tu foto. Revisa tu conexión.')
    expect(screen.getByTestId('photo-image').getAttribute('src')).toContain('user-photos/u1/1.webp')
    expect(saved).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    await waitFor(() => expect(saved).toHaveBeenCalledWith('user-photos/u1/3.webp'))
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('a file that is not a photo says so, without Reintentar', async () => {
    h.open.mockRejectedValueOnce(new Error('unreadable'))
    render(<ProfilePhotoEditor name="Carmen Silva" photoKey={null} gateway={gw()} />)
    fireEvent.change(screen.getByTestId('photo-upload-input'), { target: { files: [file()] } })
    await screen.findByText('No pudimos abrir la foto. Prueba con otra imagen.')
    expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull()
  })

  it('Quitar does not ask: the initials and «Quitamos tu foto» with Deshacer', async () => {
    const g = gw()
    const saved = vi.fn()
    render(<ProfilePhotoEditor name="Carmen Silva" photoKey="user-photos/u1/1.webp" gateway={g} onSaved={saved} />)
    fireEvent.click(screen.getByRole('button', { name: 'Quitar' }))
    expect(screen.getByTestId('photo-initials')).toBeTruthy()
    expect(screen.getByRole('button', { name: /Agregar foto/ })).toBeTruthy()
    await waitFor(() => expect(saved).toHaveBeenCalledWith(null))
    const [message, opts] = h.toast.success.mock.calls[h.toast.success.mock.calls.length - 1] as unknown as [string, { action: { label: string; onClick: () => void } }]
    expect(message).toBe('Quitamos tu foto')
    expect(opts.action.label).toBe('Deshacer')
    await act(async () => { opts.action.onClick() })
    await waitFor(() => expect(saved).toHaveBeenLastCalledWith('user-photos/u1/1.webp'))
    expect(g.restore).toHaveBeenCalledWith('user-photos/u1/1.webp')
    expect(screen.getByTestId('photo-image')).toBeTruthy()
  })

  it('a Quitar that did not save puts the photo back and takes the toast away', async () => {
    render(<ProfilePhotoEditor name="Carmen Silva" photoKey="user-photos/u1/1.webp" gateway={gw({ remove: vi.fn(async () => false) })} />)
    fireEvent.click(screen.getByRole('button', { name: 'Quitar' }))
    await waitFor(() => expect(h.toast.dismiss).toHaveBeenCalledWith('toast-1'))
    expect(screen.getByTestId('photo-image')).toBeTruthy()
  })

  it('Elegir otra closes the crop and opens the file picker again', async () => {
    render(<ProfilePhotoEditor name="Carmen Silva" photoKey={null} gateway={gw()} />)
    const input = screen.getByTestId('photo-upload-input') as HTMLInputElement
    const click = vi.spyOn(input, 'click')
    await chooseAndCrop()
    fireEvent.click(screen.getByRole('button', { name: 'Elegir otra' }))
    expect(click).toHaveBeenCalled()
    await waitFor(() => expect(screen.queryByText('Usar esta foto')).toBeNull())
  })
})
