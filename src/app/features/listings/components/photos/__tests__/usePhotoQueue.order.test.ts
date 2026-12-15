// @vitest-environment jsdom
// PUB-04b: Editar's photo grid hands the queue a whole new order (or one
// photo fewer), and Deshacer puts a removed photo back where it was.
import { describe, it, expect, beforeAll } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { usePhotoQueue } from '../usePhotoQueue'

beforeAll(() => {
  URL.createObjectURL = () => 'blob:x'
  URL.revokeObjectURL = () => {}
})

const start = () => renderHook(() => usePhotoQueue({
  existingPhotoUrls: ['k1', 'k2', 'k3'],
  existingPhotoBlurHashes: ['h1', 'h2', 'h3'],
  photos: [],
}))

describe('usePhotoQueue — setOrder and restore', () => {
  it('a new order moves the cover and keeps keys and hashes aligned', () => {
    const { result } = start()
    const ids = result.current.items.map((i) => i.id)
    act(() => result.current.setOrder([ids[2]!, ids[0]!, ids[1]!]))
    const out = result.current.toSubmitData()
    expect(out.existingPhotoUrls).toEqual(['k3', 'k1', 'k2'])
    expect(out.existingPhotoBlurHashes).toEqual(['h3', 'h1', 'h2'])
  })

  it('an order without a photo removes it; Deshacer puts it back in its place', () => {
    const { result } = start()
    const [a, b, c] = result.current.items
    act(() => result.current.setOrder([a!.id, c!.id]))
    expect(result.current.toSubmitData().existingPhotoUrls).toEqual(['k1', 'k3'])
    act(() => result.current.restore(b!, 1))
    expect(result.current.toSubmitData().existingPhotoUrls).toEqual(['k1', 'k2', 'k3'])
    // Twice does nothing.
    act(() => result.current.restore(b!, 1))
    expect(result.current.items).toHaveLength(3)
  })
})
