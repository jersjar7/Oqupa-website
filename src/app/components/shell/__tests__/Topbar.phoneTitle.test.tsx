// @vitest-environment jsdom
// COV-07 design review: on a phone with the phone shell on, a long greeting
// («Buenas noches, Claude») wraps at 24 px instead of losing the name to «…».
// Without it (the switch off, a computer), the title is as before.
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'

vi.mock('../viewAsContext', () => ({ useViewAs: () => ({ viewAs: 'self', setViewAs: vi.fn() }) }))
vi.mock('../ViewAsMenu', () => ({ default: () => null }))
vi.mock('../AccessListButton', () => ({ default: () => null }))
vi.mock('@/app/features/notifications/components/NotificationBell', () => ({ default: () => null }))

import Topbar from '../Topbar'

const caps = { isAdmin: false } as never
afterEach(cleanup)

describe('Topbar title on a phone', () => {
  it('wraps, smaller, when the phone shell is on', () => {
    render(<Topbar title="Buenas noches, Claude" caps={caps} wrapTitle />)
    const h1 = screen.getByRole('heading', { name: 'Buenas noches, Claude' })
    expect(h1.className).not.toMatch(/\btruncate\b/)
    expect(h1.className).toMatch(/text-\[24px\]/)
  })
  it('is as before otherwise', () => {
    render(<Topbar title="Buenas noches, Claude" caps={caps} />)
    expect(screen.getByRole('heading', { name: 'Buenas noches, Claude' }).className).toMatch(/\btruncate\b/)
  })
})
