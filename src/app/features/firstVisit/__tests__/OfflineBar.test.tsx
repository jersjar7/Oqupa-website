// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react'
import OfflineBar from '../OfflineBar'
import { useOfflineNotice, reportOfflineFailure, pausedWhileOffline } from '../offlineNotice'

/**
 * GAP-01 (concept F81, w-offline): a computer that lost its connection keeps
 * the page it was on, with a dark bar on top — «Sin conexión», «Te mostramos
 * lo último que viste.», what could not be done, and REINTENTAR.
 */

beforeEach(() => {
  useOfflineNotice.getState().clear()
  Object.defineProperty(navigator, 'onLine', { value: true, configurable: true })
})
afterEach(() => cleanup())

function goOffline() {
  Object.defineProperty(navigator, 'onLine', { value: false, configurable: true })
}

describe('the offline bar (w-offline)', () => {
  it('says the connection is gone and that the page is the last one seen', () => {
    render(<OfflineBar onRetry={vi.fn()} />)
    const bar = screen.getByRole('status')
    expect(bar.textContent).toContain('Sin conexión')
    expect(bar.textContent).toContain('Te mostramos lo último que viste.')
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeTruthy()
  })

  it('adds what could not be done, in the same line', () => {
    goOffline()
    render(<OfflineBar onRetry={vi.fn()} />)
    act(() => reportOfflineFailure('No se pudo pausar: las 3 siguen marcadas.'))
    expect(screen.getByRole('status').textContent).toContain('Te mostramos lo último que viste. No se pudo pausar: las 3 siguen marcadas.')
  })

  it('REINTENTAR asks the page to try again', () => {
    const onRetry = vi.fn()
    render(<OfflineBar onRetry={onRetry} />)
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(onRetry).toHaveBeenCalledTimes(1)
  })
})

describe('what could not be done', () => {
  it('is kept only while the computer is offline (online, the page says it itself)', () => {
    render(<OfflineBar onRetry={vi.fn()} />)
    reportOfflineFailure('No se pudo pausar: las 3 siguen marcadas.')
    expect(useOfflineNotice.getState().failure).toBeNull()
    goOffline()
    expect(reportOfflineFailure('No se pudo pausar: las 3 siguen marcadas.')).toBe(true)
    expect(useOfflineNotice.getState().failure).toBe('No se pudo pausar: las 3 siguen marcadas.')
  })

  it('no bar on the screen (offline before the page opened, or a page without one): the page keeps saying it', () => {
    goOffline()
    expect(reportOfflineFailure('No se pudo pausar: las 3 siguen marcadas.')).toBe(false)
    expect(useOfflineNotice.getState().failure).toBeNull()
  })

  it('a phone-width screen has no bar: the page keeps saying it', () => {
    goOffline()
    render(<OfflineBar onRetry={vi.fn()} />)
    const mm = window.matchMedia
    window.matchMedia = ((q: string) => ({ matches: !q.includes('min-width'), media: q, addEventListener() {}, removeEventListener() {} })) as never
    try {
      expect(reportOfflineFailure('No se pudo pausar: las 3 siguen marcadas.')).toBe(false)
      expect(useOfflineNotice.getState().failure).toBeNull()
    } finally {
      window.matchMedia = mm
    }
  })

  it('goes with the bar', () => {
    goOffline()
    const { unmount } = render(<OfflineBar onRetry={vi.fn()} />)
    act(() => { reportOfflineFailure('No se pudo pausar: las 3 siguen marcadas.') })
    unmount()
    expect(useOfflineNotice.getState().failure).toBeNull()
  })

  it('the pause words, for one and for several', () => {
    expect(pausedWhileOffline(3)).toBe('No se pudo pausar: las 3 siguen marcadas.')
    expect(pausedWhileOffline(1)).toBe('No se pudo pausar: la propiedad sigue marcada.')
    expect(pausedWhileOffline(1200)).toBe('No se pudo pausar: las 1,200 siguen marcadas.')
  })
})
