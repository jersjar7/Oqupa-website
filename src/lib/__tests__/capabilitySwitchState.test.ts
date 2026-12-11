// @vitest-environment jsdom
// A page that exists only behind a switch needs three answers, not two:
// still reading, on, off. Otherwise it would send the person away (or say
// "not available") for the half-second before the document arrives.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'

const getDoc = vi.fn()
vi.mock('firebase/firestore', () => ({
  doc: (_db: unknown, ...path: string[]) => ({ path: path.join('/') }),
  getDoc: (ref: unknown) => getDoc(ref),
}))
vi.mock('@/lib/firebase', () => ({ db: {} }))

import { useCapabilitySwitchState, __resetCapabilitySwitchesForTests } from '../capabilitySwitches'

beforeEach(() => {
  getDoc.mockReset()
  __resetCapabilitySwitchesForTests()
})

describe('useCapabilitySwitchState', () => {
  it('is "loading" until the document is read, then on', async () => {
    let resolve!: (v: unknown) => void
    getDoc.mockReturnValue(new Promise((r) => { resolve = r }))
    const { result } = renderHook(() => useCapabilitySwitchState('activityList'))
    expect(result.current).toBe('loading')
    resolve({ exists: () => true, data: () => ({ switches: { activityList: true } }) })
    await waitFor(() => expect(result.current).toBe(true))
  })

  it('off when the switch is missing', async () => {
    getDoc.mockResolvedValue({ exists: () => true, data: () => ({ switches: {} }) })
    const { result } = renderHook(() => useCapabilitySwitchState('activityList'))
    await waitFor(() => expect(result.current).toBe(false))
  })

  it('off (not stuck loading) when the read fails', async () => {
    getDoc.mockRejectedValue(new Error('offline'))
    const { result } = renderHook(() => useCapabilitySwitchState('activityList'))
    await waitFor(() => expect(result.current).toBe(false))
  })
})
