// F-03b + F-05 — which Actividad rows offer DESHACER. The server decides in
// the end (oqupa/functions/lib/gateway/commands/undo.js checkRow); the button
// shows only where that check can pass from what the row itself says:
// applied, `undo.possible`, not undone already, inside `undo.until`, and a
// kind the server can reverse today (listing.update of the description).
import { describe, it, expect } from 'vitest'
import { activityFromDoc, canUndo, resultDisplay, undoSummary, type ActivityEvent } from '../activityDisplay'

const ts = (iso: string) => ({ toDate: () => new Date(iso), toMillis: () => Date.parse(iso) })
const NOW = new Date('2026-12-11T21:00:00Z')

const row = (over: Record<string, unknown> = {}) =>
  activityFromDoc('ev1', {
    at: ts('2026-12-11T20:45:00Z'),
    actor: { kind: 'person', uid: 'me' },
    via: 'web',
    accountKey: 'me',
    inmId: null,
    command: 'listing.update',
    target: { kind: 'listing', id: 'L1' },
    before: { version: 3, description: 'Casa amplia' },
    after: { version: 4, description: 'Casa amplia con jardín' },
    result: 'applied',
    undo: { possible: true, until: ts('2027-01-10T20:45:00Z') },
    visibleTo: ['me'],
    ...over,
  }) as ActivityEvent

describe('activityFromDoc reads the undo fields', () => {
  it('until, undoneByEventId and undoOfEventId', () => {
    const e = activityFromDoc('ev1', {
      inmId: null,
      command: 'undo',
      result: 'applied',
      undo: { possible: false, until: ts('2027-01-10T20:45:00Z'), undoneByEventId: 'ev9', undoOfEventId: 'ev0' },
    })!
    expect(e.undo).toEqual({ possible: false, until: new Date('2027-01-10T20:45:00Z'), undoneByEventId: 'ev9', undoOfEventId: 'ev0' })
  })

  it('missing fields read as none', () => {
    expect(row({ undo: { possible: true } }).undo).toEqual({ possible: true, until: null, undoneByEventId: null, undoOfEventId: null })
  })
})

describe('canUndo', () => {
  it('an applied description edit, inside its window: yes', () => {
    expect(canUndo(row(), NOW)).toBe(true)
  })

  it('an installed-app edit the backstop marked undoable: yes', () => {
    expect(canUndo(row({ actor: { kind: 'legacy_app', uid: 'me' }, via: 'legacy_app' }), NOW)).toBe(true)
  })

  it('a hidden-location description ([oculto] on both sides) can still be undone', () => {
    expect(canUndo(row({ before: { version: 3, description: '[oculto]' }, after: { version: 4, description: '[oculto]' } }), NOW)).toBe(true)
  })

  it('the server says not possible: no', () => {
    expect(canUndo(row({ undo: { possible: false } }), NOW)).toBe(false)
  })

  it('no undo field at all (rows before F-05): no', () => {
    expect(canUndo(row({ undo: undefined }), NOW)).toBe(false)
  })

  it('already undone: no', () => {
    expect(canUndo(row({ undo: { possible: true, until: ts('2027-01-10T20:45:00Z'), undoneByEventId: 'ev9' } }), NOW)).toBe(false)
  })

  it('a refused row: no', () => {
    expect(canUndo(row({ result: 'refused', refusal: { code: 'stale', message: 'x' } }), NOW)).toBe(false)
  })

  it('a row waiting for approval or marked undone: no', () => {
    expect(canUndo(row({ result: 'pending_approval' }), NOW)).toBe(false)
    expect(canUndo(row({ result: 'undone' }), NOW)).toBe(false)
  })

  it('the window has passed: no', () => {
    expect(canUndo(row({ undo: { possible: true, until: ts('2026-12-11T20:59:59Z') } }), NOW)).toBe(false)
  })

  it('no window on the row: no (the server refuses it as expired)', () => {
    expect(canUndo(row({ undo: { possible: true } }), NOW)).toBe(false)
  })

  it('an undo row itself: no (the person makes the change again)', () => {
    expect(canUndo(row({ command: 'undo', undo: { possible: false, undoOfEventId: 'ev0' } }), NOW)).toBe(false)
  })

  it('a kind the server cannot reverse yet, even if marked possible: no', () => {
    expect(canUndo(row({ command: 'listing.setStatus' }), NOW)).toBe(false)
    expect(canUndo(row({ before: { version: 3, price: 1 }, after: { version: 4, price: 2 } }), NOW)).toBe(false)
  })

  it('no target listing: no', () => {
    expect(canUndo(row({ target: null }), NOW)).toBe(false)
  })

  it('no version on the row: no (the server cannot check nobody edited since)', () => {
    expect(canUndo(row({ before: { description: 'a' }, after: { description: 'b' } }), NOW)).toBe(false)
  })
})

describe('an undone row says so', () => {
  it('applied + undoneByEventId reads "Deshecho", not "Hecho"', () => {
    expect(resultDisplay(row({ undo: { possible: false, undoneByEventId: 'ev9' } }))).toEqual({ label: 'Deshecho', tone: 'muted' })
  })

  it('a plain applied row is still "Hecho"', () => {
    expect(resultDisplay(row()).label).toBe('Hecho')
  })
})

describe('undoSummary — the confirm window says what comes back', () => {
  it('a description edit', () => {
    expect(undoSummary(row())).toBe('La descripción vuelve a como estaba antes de este cambio.')
  })
})
