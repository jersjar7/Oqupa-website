// @vitest-environment jsdom
//
// PHOTOS-50: when photos are dropped because they do not fit, the Spanish
// notice stays on screen even though the list is now full (the drop zone that
// used to hold it is gone at the maximum).
import { describe, it, expect, afterEach, beforeEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor, act } from '@testing-library/react'
import PasoFotos from '../PasoFotos'
import EditarFotos from '../EditarFotos'
import { useListingFormStore } from '@/stores/listingFormStore'

const files = (n: number, tag = 'a') =>
  Array.from({ length: n }, (_, i) => new File(['x'], `${tag}${i}.jpg`, { type: 'image/jpeg' }))

function choose(list: File[]) {
  const input = document.querySelector('input[type=file]') as HTMLInputElement
  fireEvent.change(input, { target: { files: list } })
}

beforeEach(() => {
  URL.createObjectURL = () => 'blob:x'
  URL.revokeObjectURL = () => {}
  useListingFormStore.getState().reset()
})
afterEach(() => { cleanup() })

describe('PasoFotos overflow notice', () => {
  it('51 at once: says only 50 fit', async () => {
    render(<PasoFotos />)
    choose(files(51))
    await waitFor(() => expect(screen.getByText('Solo cabían 50 fotos más; agregamos las primeras 50.')).toBeTruthy())
    expect(useListingFormStore.getState().data.photos).toHaveLength(50)
  })
  it('45 then 6: says only 5 fit', async () => {
    render(<PasoFotos />)
    choose(files(45))
    await waitFor(() => expect(useListingFormStore.getState().data.photos).toHaveLength(45))
    choose(files(6, 'b'))
    await waitFor(() => expect(screen.getByText('Solo cabían 5 fotos más; agregamos las primeras 5.')).toBeTruthy())
    expect(useListingFormStore.getState().data.photos).toHaveLength(50)
  })
  it('the notice goes away when the photo count changes', async () => {
    render(<PasoFotos />)
    choose(files(51))
    await waitFor(() => screen.getByText(/Solo cabían 50/))
    act(() => { useListingFormStore.getState().updateData({ photos: files(49) }) })
    await waitFor(() => expect(screen.queryByText(/Solo cabían 50/)).toBeNull())
  })
})

describe('EditarFotos overflow notice', () => {
  it('48 kept then 3 chosen: says only 2 fit', async () => {
    useListingFormStore.getState().updateData({
      existingPhotoUrls: Array.from({ length: 48 }, (_, i) => `property-photos/p/${i}.webp`),
    })
    render(<EditarFotos />)
    choose(files(3))
    await waitFor(() => expect(screen.getByText('Solo cabían 2 fotos más; agregamos las primeras 2.')).toBeTruthy())
  })
})

describe('a file dropped on the page while 50 photos are in', () => {
  const dropFile = () => {
    const ev = new Event('drop', { cancelable: true, bubbles: true }) as Event & { dataTransfer?: unknown }
    ev.dataTransfer = { types: ['Files'], files: files(1, 'z') }
    window.dispatchEvent(ev)
    return ev
  }
  it('Paso Fotos: browser default is prevented and the full notice shows', async () => {
    render(<PasoFotos />)
    choose(files(50))
    await waitFor(() => expect(useListingFormStore.getState().data.photos).toHaveLength(50))
    const ev = dropFile()
    expect(ev.defaultPrevented).toBe(true)
    await waitFor(() => expect(screen.getByText('Ya tienes el máximo de 50 fotos.')).toBeTruthy())
    expect(useListingFormStore.getState().data.photos).toHaveLength(50)
  })
  it('Editar fotos: same', async () => {
    useListingFormStore.getState().updateData({
      existingPhotoUrls: Array.from({ length: 50 }, (_, i) => `property-photos/p/${i}.webp`),
    })
    render(<EditarFotos />)
    const ev = dropFile()
    expect(ev.defaultPrevented).toBe(true)
    await waitFor(() => expect(screen.getByText('Ya tienes el máximo de 50 fotos.')).toBeTruthy())
  })
})
