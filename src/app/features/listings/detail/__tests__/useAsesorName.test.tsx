// @vitest-environment jsdom
// ALN-05: the asesor's name comes only from his public profile.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'

const getProfile = vi.fn()
vi.mock('@/app/features/companyPages/services/publicPagesService', () => ({ publicPagesService: { getProfile: (uid: string) => getProfile(uid) } }))
const { useAsesorName } = await import('../useAsesorName')

beforeEach(() => getProfile.mockReset())

describe('useAsesorName', () => {
  it('no asesor: no read, no name', () => {
    const { result } = renderHook(() => useAsesorName(null))
    expect(result.current).toBeNull()
    expect(getProfile).not.toHaveBeenCalled()
  })
  it('a public profile: its name', async () => {
    getProfile.mockResolvedValue({ name: 'Miguel Castro' })
    const { result } = renderHook(() => useAsesorName('a1'))
    await waitFor(() => expect(result.current).toBe('Miguel Castro'))
    expect(getProfile).toHaveBeenCalledWith('a1')
  })
  it('a profile that is not public (null) or a failed read: no name', async () => {
    getProfile.mockResolvedValueOnce(null)
    const a = renderHook(() => useAsesorName('a1'))
    await waitFor(() => expect(getProfile).toHaveBeenCalled())
    expect(a.result.current).toBeNull()
    getProfile.mockRejectedValueOnce(new Error('offline'))
    const b = renderHook(() => useAsesorName('a2'))
    await waitFor(() => expect(getProfile).toHaveBeenCalledTimes(2))
    expect(b.result.current).toBeNull()
  })
  it('the name of a previous asesor never shows for another', async () => {
    getProfile.mockResolvedValueOnce({ name: 'Miguel Castro' }).mockReturnValueOnce(new Promise(() => {}))
    const { result, rerender } = renderHook(({ uid }) => useAsesorName(uid), { initialProps: { uid: 'a1' } })
    await waitFor(() => expect(result.current).toBe('Miguel Castro'))
    rerender({ uid: 'a2' })
    expect(result.current).toBeNull()
  })
})
