// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { openBlob } from '../ownerAuthorisationFile'

beforeEach(() => {
  vi.restoreAllMocks()
  URL.createObjectURL = vi.fn(() => 'blob:x')
  URL.revokeObjectURL = vi.fn()
})

describe('openBlob', () => {
  it('opens a PDF or a photo in a new tab and cuts the opener — and counts it as opened (no `noopener` feature, which makes open() answer null)', () => {
    const tab = { opener: 'page' } as unknown as Window
    const open = vi.spyOn(window, 'open').mockReturnValue(tab)
    expect(openBlob({ name: 'a.pdf', contentType: 'application/pdf', size: 3, base64: 'QUJD' })).toBe(true)
    expect(open).toHaveBeenCalledWith('blob:x', '_blank')
    expect((tab as unknown as { opener: unknown }).opener).toBeNull()
  })
  it('says false when the browser blocked the tab', () => {
    vi.spyOn(window, 'open').mockReturnValue(null)
    expect(openBlob({ name: 'a.pdf', contentType: 'application/pdf', size: 3, base64: 'QUJD' })).toBe(false)
  })
  it('never opens a type that is not a PDF or a photo', () => {
    const open = vi.spyOn(window, 'open').mockReturnValue({} as Window)
    for (const contentType of ['text/html', 'image/svg+xml', 'application/javascript', '']) {
      expect(openBlob({ name: 'x', contentType, size: 1, base64: 'QUJD' })).toBe(false)
    }
    expect(open).not.toHaveBeenCalled()
  })
})
