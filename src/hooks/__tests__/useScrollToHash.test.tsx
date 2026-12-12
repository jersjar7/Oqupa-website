// @vitest-environment jsdom
// A link to a section of a page ("/#caracteristicas", "/privacy#cookies")
// lands on that section, after the layout's scroll-to-top on a route change.
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, act } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { useScrollToHash } from '../useScrollToHash'

function Page() {
  useScrollToHash()
  return <section id="caracteristicas">x</section>
}

afterEach(() => { vi.useRealTimers() })

describe('useScrollToHash', () => {
  it('scrolls to the element the address names', () => {
    vi.useFakeTimers()
    const spy = vi.fn()
    Element.prototype.scrollIntoView = spy
    render(<MemoryRouter initialEntries={['/#caracteristicas']}><Page /></MemoryRouter>)
    act(() => { vi.advanceTimersByTime(100) })
    expect(spy).toHaveBeenCalledWith({ block: 'start' })
  })

  it('no hash: does nothing', () => {
    vi.useFakeTimers()
    const spy = vi.fn()
    Element.prototype.scrollIntoView = spy
    render(<MemoryRouter initialEntries={['/']}><Page /></MemoryRouter>)
    act(() => { vi.advanceTimersByTime(100) })
    expect(spy).not.toHaveBeenCalled()
  })
})
