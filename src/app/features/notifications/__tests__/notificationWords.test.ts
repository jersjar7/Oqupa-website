// DISC-19 — the words of a notification row, the same as the app's list
// (oqupa/lib/.../notifications_page.dart: _formatTimestamp and _groupFor).
import { describe, it, expect } from 'vitest'
import { notificationTime, notificationGroup, groupNotifications } from '../notificationWords'

const now = new Date(2026, 11, 13, 15, 0, 0) // Sun 13 Dec 2026, 15:00 local
const ago = (ms: number) => new Date(now.getTime() - ms)
const MIN = 60_000
const H = 60 * MIN
const D = 24 * H

describe('notificationTime (the app wording)', () => {
  it('under a minute: Ahora', () => {
    expect(notificationTime(ago(30_000), now)).toBe('Ahora')
  })
  it('minutes, hours, days', () => {
    expect(notificationTime(ago(5 * MIN), now)).toBe('Hace 5 min')
    expect(notificationTime(ago(3 * H), now)).toBe('Hace 3 h')
    expect(notificationTime(ago(1 * D), now)).toBe('Hace 1 día')
    expect(notificationTime(ago(4 * D), now)).toBe('Hace 4 días')
  })
  // COV-07 (concept w-x-notifs-older, C37): under «Anteriores» the time
  // becomes the date as drawn, «2 nov»; another year adds the year.
  it('a week or more: the date, as drawn («2 nov»)', () => {
    expect(notificationTime(new Date(2026, 10, 2, 9, 0), now)).toBe('2 nov')
    expect(notificationTime(new Date(2026, 9, 28, 9, 0), now)).toBe('28 oct')
    expect(notificationTime(new Date(2026, 8, 3, 9, 0), now)).toBe('3 set')
  })
  it('a date from another year carries the year', () => {
    expect(notificationTime(new Date(2025, 11, 28, 9, 0), now)).toBe('28 dic 2025')
  })
  it('a time slightly ahead of the browser clock reads Ahora, never a negative', () => {
    expect(notificationTime(new Date(now.getTime() + 20_000), now)).toBe('Ahora')
  })
})

describe('notificationGroup (Hoy, Esta semana, Anteriores)', () => {
  it('same calendar day is Hoy, even early in the morning', () => {
    expect(notificationGroup(new Date(2026, 11, 13, 0, 5), now)).toBe('Hoy')
  })
  it('yesterday up to six days back is Esta semana', () => {
    expect(notificationGroup(new Date(2026, 11, 12, 23, 59), now)).toBe('Esta semana')
    expect(notificationGroup(new Date(2026, 11, 7, 8, 0), now)).toBe('Esta semana')
  })
  it('seven days back or more is Anteriores', () => {
    expect(notificationGroup(new Date(2026, 11, 6, 23, 0), now)).toBe('Anteriores')
  })
})

describe('groupNotifications', () => {
  it('keeps the newest-first order and starts a group whenever the bucket changes', () => {
    const items = [
      { id: 'a', createdAt: ago(1 * H) },
      { id: 'b', createdAt: ago(2 * H) },
      { id: 'c', createdAt: ago(2 * D) },
      { id: 'd', createdAt: ago(30 * D) },
    ]
    expect(groupNotifications(items, now).map((g) => [g.label, g.items.map((i) => i.id)])).toEqual([
      ['Hoy', ['a', 'b']],
      ['Esta semana', ['c']],
      ['Anteriores', ['d']],
    ])
  })
  it('nothing in, nothing out', () => {
    expect(groupNotifications([], now)).toEqual([])
  })
})
