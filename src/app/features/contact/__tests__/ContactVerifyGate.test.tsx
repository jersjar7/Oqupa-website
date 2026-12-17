// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, cleanup, act } from '@testing-library/react'

// ONB-04 — the seam between the listing and the Entrar window for
// w-verifygate: opened once per opening, with the listing as the way back;
// confirmed → the listing carries on; anything else → closed.

import ContactVerifyGate from '../ContactVerifyGate'
import { useEntrarStore } from '@/app/features/entrar/entrarStore'

afterEach(() => {
  cleanup()
  act(() => useEntrarStore.getState().closeEntrar())
})

function renderGate(open: boolean, cb = { onClose: vi.fn(), onConfirmed: vi.fn() }) {
  const utils = render(<ContactVerifyGate open={open} returnTo="/property/p1#contactar" {...cb} />)
  return { ...utils, ...cb }
}

describe('ContactVerifyGate', () => {
  it('opens the Entrar window on the gate, with the listing as the way back', () => {
    renderGate(true)
    const s = useEntrarStore.getState()
    expect(s.isOpen).toBe(true)
    expect(s.start).toEqual({ view: 'verify-gate' })
    expect(s.contact).toEqual({ title: 'Confirma tu correo', body: '', returnTo: '/property/p1#contactar' })
  })

  it('closed open: nothing opens', () => {
    renderGate(false)
    expect(useEntrarStore.getState().isOpen).toBe(false)
  })

  it('confirmed (closed as signed in): the listing carries on', () => {
    const { onConfirmed, onClose } = renderGate(true)
    act(() => useEntrarStore.getState().closeEntrar('signed-in'))
    expect(onConfirmed).toHaveBeenCalledTimes(1)
    expect(onClose).not.toHaveBeenCalled()
  })

  it('sent through the account steps (/app/verify): the listing does not carry on behind them', () => {
    const { onConfirmed, onClose } = renderGate(true)
    act(() => useEntrarStore.getState().closeEntrar('steps'))
    expect(onConfirmed).not.toHaveBeenCalled()
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('dismissed: closed, nothing carries on', () => {
    const { onConfirmed, onClose } = renderGate(true)
    act(() => useEntrarStore.getState().closeEntrar())
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(onConfirmed).not.toHaveBeenCalled()
  })

  it('withdrawn by the page (another listing, another person): the window goes too', () => {
    const cb = { onClose: vi.fn(), onConfirmed: vi.fn() }
    const { rerender } = render(<ContactVerifyGate open returnTo="/property/p1#contactar" {...cb} />)
    rerender(<ContactVerifyGate open={false} returnTo="/property/p1#contactar" {...cb} />)
    expect(useEntrarStore.getState().isOpen).toBe(false)
  })

  it('leaving the listing with it up closes it', () => {
    const { unmount } = renderGate(true)
    unmount()
    expect(useEntrarStore.getState().isOpen).toBe(false)
  })
})
