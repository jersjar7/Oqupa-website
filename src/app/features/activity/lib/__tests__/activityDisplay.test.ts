// F-03b — the plain Actividad list (platform spec 05 §1). Every word on a row
// comes from these functions: who, through what, what changed, when, result.
import { describe, it, expect } from 'vitest'
import {
  activityFromDoc,
  titleFor,
  actionLabel,
  changesOf,
  resultDisplay,
  whenLabel,
  whoLabel,
  viaLabel,
} from '../activityDisplay'

const ts = (iso: string) => ({ toDate: () => new Date(iso) })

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
    undo: { possible: false },
    visibleTo: ['me'],
    ...over,
  })!

describe('activityFromDoc', () => {
  it('reads a server row', () => {
    const e = row()
    expect(e.id).toBe('ev1')
    expect(e.at?.toISOString()).toBe('2026-12-11T20:45:00.000Z')
    expect(e.actor).toEqual({ kind: 'person', uid: 'me', client: null })
    expect(e.target).toEqual({ kind: 'listing', id: 'L1' })
    expect(e.result).toBe('applied')
  })

  it('a row without a target (a refusal about someone else\'s item) keeps no target', () => {
    expect(row({ target: undefined, result: 'refused' }).target).toBeNull()
  })

  it('a time still pending on the server reads as null, not as now', () => {
    expect(row({ at: null }).at).toBeNull()
  })

  it('a company row is never shown here (personal rows only)', () => {
    expect(activityFromDoc('x', { inmId: 'inm1', actor: { kind: 'person', uid: 'me' }, result: 'applied' })).toBeNull()
  })

  it('garbage is dropped, not thrown', () => {
    expect(activityFromDoc('x', null)).toBeNull()
    expect(activityFromDoc('x', 'nope')).toBeNull()
  })
})

describe('who and through what', () => {
  it('the reader is "Tú"', () => {
    expect(whoLabel(row(), 'me')).toBe('Tú')
  })
  it('an installed app writing for the reader is still the reader', () => {
    expect(whoLabel(row({ actor: { kind: 'legacy_app', uid: 'me' } }), 'me')).toBe('Tú')
  })
  it('someone else on the same listing', () => {
    expect(whoLabel(row({ actor: { kind: 'person', uid: 'asesor' } }), 'me')).toBe('Otra persona')
  })
  it('la asistente, an AI, Oqupa, the team and payments', () => {
    expect(whoLabel(row({ actor: { kind: 'asistente', uid: 'me' } }), 'me')).toBe('Tu asistente')
    expect(whoLabel(row({ actor: { kind: 'ai', uid: 'me', client: 'claude' } }), 'me')).toBe('Claude')
    expect(whoLabel(row({ actor: { kind: 'ai', uid: 'me', client: 'chatgpt' } }), 'me')).toBe('ChatGPT')
    expect(whoLabel(row({ actor: { kind: 'ai', uid: 'me' } }), 'me')).toBe('Una IA conectada')
    expect(whoLabel(row({ actor: { kind: 'system', uid: null } }), 'me')).toBe('Oqupa')
    expect(whoLabel(row({ actor: { kind: 'team', uid: 't' } }), 'me')).toBe('Equipo de Oqupa')
    expect(whoLabel(row({ actor: { kind: 'stripe', uid: null } }), 'me')).toBe('Pago con tarjeta')
  })
  it('each channel, in Spanish', () => {
    expect(viaLabel('app')).toBe('desde la app')
    expect(viaLabel('web')).toBe('desde la web')
    expect(viaLabel('mcp')).toBe('desde una IA conectada')
    expect(viaLabel('asistente')).toBe('desde la asistente')
    expect(viaLabel('legacy_app')).toBe('desde una versión anterior de la app')
    expect(viaLabel('server')).toBe('automático')
    expect(viaLabel('webhook')).toBe('automático')
    expect(viaLabel('team_console')).toBe('desde el equipo de Oqupa')
    expect(viaLabel('something-new')).toBe('')
  })
})

describe('what was done', () => {
  it('names the commands people make today', () => {
    expect(actionLabel('listing.update')).toBe('Publicación editada')
    expect(actionLabel('listing.setStatus')).toBe('Estado cambiado')
    expect(actionLabel('listing.delete')).toBe('Publicación eliminada')
    expect(actionLabel('undo')).toBe('Cambio deshecho')
  })
  it('a command it does not know yet is a plain "Cambio", never the code name', () => {
    expect(actionLabel('house.answerCheck')).toBe('Cambio')
  })
})

describe('what changed', () => {
  it('lists only real fields, never version, with before and after', () => {
    expect(changesOf(row())).toEqual([
      { field: 'description', label: 'Descripción', before: 'Casa amplia', after: 'Casa amplia con jardín' },
    ])
  })
  it('turns values into words: status, operation, booleans, numbers, empty', () => {
    const e = row({
      before: { version: 1, status: 'active', operationType: 'venta', showExactLocation: true, price: 85000, title: '' },
      after: { version: 2, status: 'deactivated', operationType: 'alquiler', showExactLocation: false, price: 90000, title: 'Casa' },
    })
    expect(changesOf(e)).toEqual([
      { field: 'status', label: 'Estado', before: 'Disponible', after: 'Desactivado' },
      { field: 'operationType', label: 'Operación', before: 'Venta', after: 'Alquiler' },
      { field: 'showExactLocation', label: 'Ubicación exacta visible', before: 'Sí', after: 'No' },
      { field: 'price', label: 'Precio', before: '85,000', after: '90,000' },
      { field: 'title', label: 'Título', before: 'Vacío', after: 'Casa' },
    ])
  })
  it('LST-12: Reservada reads as words; its two dates are never a line', () => {
    const e = row({
      before: { version: 3, availability: null, reservedAt: null, reservedConfirmedAt: null },
      after: { version: 4, availability: 'reserved', reservedAt: { seconds: 1 }, reservedConfirmedAt: { seconds: 1 } },
    })
    expect(changesOf(e)).toEqual([
      { field: 'availability', label: 'Disponibilidad', before: 'Disponible', after: 'Reservada' },
    ])
  })
  it('a field it does not know is "Otro dato", never an English field name', () => {
    expect(changesOf(row({ before: { version: 1, fooBar: 1 }, after: { version: 2, fooBar: 2 } }))[0]?.label).toBe('Otro dato')
  })
  it('a description hidden on both sides (hidden location) says it changed, once, no before/after', () => {
    const e = row({ before: { version: 1, description: '[oculto]' }, after: { version: 2, description: '[oculto]' } })
    expect(changesOf(e)[0]).toMatchObject({ hidden: true, before: '', after: '' })
  })
  it('a hidden description gives the location as the reason', () => {
    const e = row({ before: { version: 1, description: '[oculto]' }, after: { version: 2, description: '[oculto]' } })
    expect(changesOf(e)[0]?.hiddenNote).toBe('Cambió. No se muestra porque la ubicación de esta publicación está oculta.')
  })

  // Found on staging 2026-12-11: every website edit re-copied the profile's
  // contact block onto the listing (the server removes it again at once). The
  // row then showed "Otro dato — Cambió. No se muestra porque la ubicación …
  // está oculta" on a listing whose location was NOT hidden.
  it('the contact copy on the listing (contactInfo) is never a line: the server removes it at once', () => {
    const e = row({
      via: 'legacy_app',
      before: { version: 10, contactInfo: '[oculto]', description: 'Casa real' },
      after: { version: 11, contactInfo: '[oculto]', description: 'Casa falsa' },
    })
    expect(changesOf(e)).toEqual([{ field: 'description', label: 'Descripción', before: 'Casa real', after: 'Casa falsa' }])
  })
  it('a row whose only change is that contact copy has no lines', () => {
    expect(changesOf(row({ before: { version: 1, contactInfo: null }, after: { version: 2, contactInfo: '[oculto]' } }))).toEqual([])
  })
  it('a hidden phone has a Spanish name and says why it is not shown — never the location reason', () => {
    const e = row({ before: { version: 1, whatsappPhoneNumber: '[oculto]' }, after: { version: 2, whatsappPhoneNumber: '[oculto]' } })
    expect(changesOf(e)[0]).toMatchObject({
      label: 'Teléfono de WhatsApp',
      hidden: true,
      hiddenNote: 'Cambió. No se muestra para proteger los datos de contacto.',
    })
  })
  it('a phone added or removed is hidden too, never "[oculto]" on screen', () => {
    const e = row({ before: { version: 1, assignedRealtorPhoneNumber: null }, after: { version: 2, assignedRealtorPhoneNumber: '[oculto]' } })
    expect(changesOf(e)[0]).toMatchObject({ label: 'Teléfono del asesor', hidden: true, before: '', after: '' })
  })
  it('another value the server hid never claims the location as the reason', () => {
    const e = row({ before: { version: 1, fooBar: '[oculto]' }, after: { version: 2, fooBar: '[oculto]' } })
    expect(changesOf(e)[0]).toMatchObject({ hidden: true, hiddenNote: 'Cambió. Este dato no se muestra.' })
  })
  it('a price as the listing stores it ({amount, currency}) reads as money', () => {
    const e = row({
      before: { version: 1, price: { amount: 250000, currency: 'PEN' } },
      after: { version: 2, price: { amount: 90000, currency: 'USD' } },
    })
    expect(changesOf(e)[0]).toEqual({ field: 'price', label: 'Precio', before: 'S/. 250,000', after: 'US$ 90,000' })
  })

  it('cuts very long text', () => {
    const long = 'a'.repeat(400)
    expect(changesOf(row({ before: { version: 1, description: long }, after: { version: 2, description: 'b' } }))[0]?.before.length ?? Infinity).toBeLessThanOrEqual(241)
  })
  it('a map or list is "Varios datos"', () => {
    expect(changesOf(row({ before: { version: 1, media: { a: 1 } }, after: { version: 2, media: [1] } }))[0]).toMatchObject({ before: 'Varios datos', after: 'Varios datos' })
  })
  it('a refused row has no changes', () => {
    expect(changesOf(row({ result: 'refused', before: undefined, after: undefined }))).toEqual([])
  })
})

describe('result and time', () => {
  it('applied, refused with its reason, pending and undone', () => {
    expect(resultDisplay(row())).toEqual({ label: 'Hecho', tone: 'success' })
    expect(resultDisplay(row({ result: 'refused', refusal: { code: 'stale', message: 'Alguien cambió esto mientras lo editabas. Vuelve a abrirlo.' } })))
      .toEqual({ label: 'No se hizo', tone: 'danger', detail: 'Alguien cambió esto mientras lo editabas. Vuelve a abrirlo.' })
    expect(resultDisplay(row({ result: 'pending_approval' }))).toEqual({ label: 'Por aprobar', tone: 'pending' })
    expect(resultDisplay(row({ result: 'undone' }))).toEqual({ label: 'Deshecho', tone: 'muted' })
  })
  it('a refusal without a message still says something in Spanish', () => {
    expect(resultDisplay(row({ result: 'refused' })).detail).toBe('No se pudo hacer este cambio.')
  })
  it('shows the Lima date and time', () => {
    // 20:45 UTC is 3:45 p. m. in Lima (UTC-5, no daylight saving).
    const label = whenLabel(new Date('2026-12-11T20:45:00Z'))
    expect(label).toMatch(/11 de diciembre de 2026/)
    expect(label).toMatch(/3:45/)
  })
  it('a time not yet written by the server says "Hace un momento"', () => {
    expect(whenLabel(null)).toBe('Hace un momento')
  })

  it('the time never breaks across lines ("3:45 p. m." stays together beside DESHACER)', () => {
    const label = whenLabel(new Date('2026-12-11T20:45:00Z'))
    expect(label).toMatch(/3:45\u00a0p\.\u00a0m\.$/)
  })
})

describe('review round 1', () => {
  it('a refused row is titled as an attempt, never as if it happened', () => {
    expect(titleFor(row({ result: 'refused' }))).toBe('Intento de editar la publicación')
    expect(titleFor(row({ result: 'refused', command: 'listing.delete' }))).toBe('Intento de eliminar la publicación')
    expect(titleFor(row({ result: 'refused', command: 'house.answerCheck' }))).toBe('Intento de cambio')
    expect(titleFor(row({ result: 'pending_approval' }))).toBe('Cambio por aprobar')
    expect(titleFor(row())).toBe('Publicación editada')
  })
  it('reads the gateway records (session.*) are not changes and are left out', () => {
    expect(activityFromDoc('s', { inmId: null, command: 'session.capabilities', result: 'refused', actor: { kind: 'person', uid: 'me' } })).toBeNull()
  })
  it('a price carries its currency when the row has it', () => {
    const e = row({ before: { version: 1, price: 85000, currency: 'USD' }, after: { version: 2, price: 82000, currency: 'USD' } })
    expect(changesOf(e).find((c) => c.field === 'price')).toMatchObject({ before: 'US$ 85,000', after: 'US$ 82,000' })
  })
})
