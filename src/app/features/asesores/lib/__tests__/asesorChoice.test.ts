// PUB-16 — the words and rules of "Asesores interesados" on the website.
// They mirror the app (oqupa lib/models/1_domain/features/asesores_interesados/
// asesor_choice.dart, PUB-15) word for word; a change here is a change there.
import { describe, it, expect } from 'vitest'
import {
  ASESOR_COPY,
  firstName,
  fullName,
  worksFor,
  initials,
  offeredAgo,
  homeWord,
  namesLine,
  orderClaims,
  cardMode,
  asesorBanner,
  dismissKey,
  isDismissed,
  type ClaimLike,
} from '../asesorChoice'

const NOW = new Date('2026-12-13T15:00:00Z')
const ago = (ms: number) => new Date(NOW.getTime() - ms)
const H = 3600 * 1000
const D = 24 * H

const claim = (realtorId: string, realtorName: string, extra: Partial<ClaimLike> = {}): ClaimLike => ({
  id: `L1_${realtorId}`, realtorId, realtorName, realtorBusinessName: '', realtorPhone: '+51900000001', claimedAt: ago(D), ...extra,
})
const MIGUEL = claim('m', 'Miguel Castro', { claimedAt: ago(2 * D) })
const ROSA = claim('r', 'Rosa Chunga', { realtorBusinessName: 'Grupo Tallán', claimedAt: ago(5 * D) })
const JORGE = claim('j', 'Jorge Morales', { claimedAt: ago(3 * H) })

describe('the app\'s words', () => {
  it('the screen, the sheet and the stop question say what the app says', () => {
    expect(ASESOR_COPY.title).toBe('Asesores interesados')
    expect(ASESOR_COPY.youChoose).toBe('Tú eliges a uno, o a ninguno.')
    expect(ASESOR_COPY.chooseButton('Miguel')).toBe('Elegir a Miguel')
    expect(ASESOR_COPY.switchButton('Rosa')).toBe('Cambiar a Rosa')
    expect(ASESOR_COPY.question('Miguel')).toBe('¿Trabajar con Miguel?')
    expect(ASESOR_COPY.getsWhatsApp('Miguel')).toBe('Miguel recibe tu WhatsApp.')
    expect(ASESOR_COPY.confirm('Miguel')).toBe('Sí, elegir a Miguel')
    expect(ASESOR_COPY.switchConfirm('Rosa')).toBe('Sí, cambiar a Rosa')
    expect(ASESOR_COPY.switchLine('Rosa', 'Miguel')).toBe('Rosa recibe tu WhatsApp. Miguel deja de recibir los mensajes de compradores.')
    expect(ASESOR_COPY.invitationLine('Miguel')).toBe('Le enviamos una invitación a Miguel. Cuando acepte, recibe los mensajes de compradores.')
    expect(ASESOR_COPY.invite('Miguel')).toBe('Sí, invitar a Miguel')
    expect(ASESOR_COPY.stopButton('Miguel')).toBe('Dejar de trabajar con Miguel')
    expect(ASESOR_COPY.stopQuestion('Miguel')).toBe('¿Dejar de trabajar con Miguel?')
    expect(ASESOR_COPY.stopAction).toBe('Dejar de trabajar')
    expect(ASESOR_COPY.cancelInvitation).toBe('Cancelar invitación')
    expect(ASESOR_COPY.nowWorking('Miguel')).toBe('Ahora trabajas con Miguel.')
    expect(ASESOR_COPY.sentWhatsApp).toBe('Le enviamos tu WhatsApp.')
    expect(ASESOR_COPY.receivesMessages('Miguel')).toBe('Miguel recibe los mensajes de compradores.')
    expect(ASESOR_COPY.untilAccepts('Miguel')).toBe('Los compradores te escriben a ti hasta que Miguel acepte.')
    expect(ASESOR_COPY.menuEntry(3)).toBe('Asesores interesados (3)')
    expect(ASESOR_COPY.offered('hace 2 días')).toBe('Se ofreció hace 2 días')
    expect(ASESOR_COPY.noneForNow).toBe('Ninguno por ahora')
    expect(ASESOR_COPY.declinedSection).toBe('No aceptaron')
  })

  it('the stop window says buyers write to the owner again, as the concept does', () => {
    expect(ASESOR_COPY.stopMessage).toBe('Los compradores te escribirán a ti. Puedes elegir otro asesor cuando quieras.')
  })
})

describe('names', () => {
  it('first and full names, never empty', () => {
    expect(firstName('  Miguel   Castro ')).toBe('Miguel')
    expect(firstName('')).toBe('tu asesor')
    expect(fullName('Miguel  Castro')).toBe('Miguel Castro')
    expect(fullName(' ')).toBe('Tu asesor')
  })

  it('who he works for', () => {
    expect(worksFor('')).toBe('Asesor independiente')
    expect(worksFor(' Grupo Tallán ')).toBe('Grupo Tallán')
  })

  it('initials for the round picture', () => {
    expect(initials('Miguel Castro')).toBe('MC')
    expect(initials('Maximiliano Fernández Ruiz')).toBe('MF')
    expect(initials('ñahui')).toBe('Ñ')
    expect(initials('')).toBe('A')
  })

  it('a list of first names, at most three, then how many more', () => {
    expect(namesLine([MIGUEL])).toBe('Miguel')
    expect(namesLine([MIGUEL, ROSA])).toBe('Miguel y Rosa')
    expect(namesLine([MIGUEL, ROSA, JORGE])).toBe('Miguel, Rosa y Jorge')
    expect(namesLine([MIGUEL, ROSA, JORGE, claim('x', 'Ana Paz')])).toBe('Miguel, Rosa, Jorge y 1 más')
  })
})

describe('offeredAgo — the app\'s "hace …"', () => {
  it.each([
    [0, 'hace un momento'],
    [-5 * 60 * 1000, 'hace un momento'],
    [60 * 1000, 'hace 1 minuto'],
    [5 * 60 * 1000, 'hace 5 minutos'],
    [H, 'hace 1 hora'],
    [3 * H, 'hace 3 horas'],
    [D + H, 'ayer'],
    [2 * D, 'hace 2 días'],
    [7 * D, 'hace 1 semana'],
    [15 * D, 'hace 2 semanas'],
  ])('%i ms ago → %s', (ms, words) => {
    expect(offeredAgo(ago(ms), NOW)).toBe(words)
  })
})

describe('homeWord — how the banners name the house', () => {
  it('"tu casa en Castilla", lower case, with the district when known', () => {
    expect(homeWord('casa', 'Castilla')).toBe('tu casa en Castilla')
    expect(homeWord('departamento', '')).toBe('tu departamento')
    expect(homeWord('local', 'Piura')).toBe('tu local comercial en Piura')
    expect(homeWord('habitacion', 'Piura')).toBe('tu cuarto en Piura')
  })
})

describe('orderClaims — her asesor first, then the others; who declined apart', () => {
  it('no asesor: first come first served, as the app', () => {
    const { active, declined } = orderClaims([MIGUEL, ROSA, JORGE], {})
    expect(active.map((c) => c.realtorId)).toEqual(['r', 'm', 'j'])
    expect(declined).toEqual([])
  })

  it('the chosen asesor first', () => {
    const { active } = orderClaims([MIGUEL, ROSA, JORGE], { assignedRealtorId: 'j', assignmentStatus: 'accepted' })
    expect(active.map((c) => c.realtorId)).toEqual(['j', 'r', 'm'])
  })

  it('who declined goes to "No aceptaron"', () => {
    const { active, declined } = orderClaims([MIGUEL, ROSA], { declinedRealtorIds: ['r'] })
    expect(active.map((c) => c.realtorId)).toEqual(['m'])
    expect(declined.map((c) => c.realtorId)).toEqual(['r'])
  })
})

describe('cardMode — what each card offers', () => {
  const none = {}
  const accepted = { assignedRealtorId: 'm', assignmentStatus: 'accepted' }
  const pending = { assignedRealtorId: 'm', assignmentStatus: 'pending_acceptance' }

  it('gateway on, nobody chosen: ELEGIR on every card', () => {
    expect(cardMode(ROSA, none, true)).toBe('choose')
  })

  it('gateway on, Miguel chosen: his card is chosen, the others CAMBIAR A', () => {
    expect(cardMode(MIGUEL, accepted, true)).toBe('chosen')
    expect(cardMode(ROSA, accepted, true)).toBe('switch')
  })

  it('gateway on, an older app\'s invitation pending: his card is pending and can be confirmed; the others can be chosen', () => {
    expect(cardMode(MIGUEL, pending, true)).toBe('pending-choose')
    expect(cardMode(ROSA, pending, true)).toBe('choose')
  })

  it('gateway off (production): today\'s invitation, one at a time', () => {
    expect(cardMode(ROSA, none, false)).toBe('invite')
    expect(cardMode(MIGUEL, pending, false)).toBe('pending')
    expect(cardMode(ROSA, pending, false)).toBe('none')
    expect(cardMode(MIGUEL, accepted, false)).toBe('chosen')
    expect(cardMode(ROSA, accepted, false)).toBe('none')
  })
})

describe('asesorBanner — the line at the top of Mis propiedades', () => {
  const home = { propertyType: 'casa' as const, distrito: 'Castilla', isRental: false }

  it('Miguel chosen: "Trabajas con Miguel Castro en tu casa en Castilla"', () => {
    const b = asesorBanner({ status: 'active', assignedRealtorId: 'm', assignmentStatus: 'accepted', wantsRealtorHelp: true, currentClaimsCount: 3 }, [MIGUEL, ROSA, JORGE], home)
    expect(b).toEqual({
      kind: 'chosen',
      asesor: MIGUEL,
      title: 'Trabajas con Miguel Castro en tu casa en Castilla',
      line: 'Miguel recibe los mensajes de compradores.',
    })
  })

  it('an invitation pending: buyers still reach her', () => {
    const b = asesorBanner({ status: 'active', assignedRealtorId: 'm', assignmentStatus: 'pending_acceptance' }, [MIGUEL], home)
    expect(b).toMatchObject({ kind: 'pending', title: 'Invitaste a Miguel Castro para tu casa en Castilla', line: 'Los compradores te escriben a ti hasta que Miguel acepte.' })
  })

  it('offers waiting, none chosen: how many, who, and that she chooses', () => {
    const b = asesorBanner({ status: 'active', wantsRealtorHelp: true, currentClaimsCount: 3 }, [MIGUEL, ROSA, JORGE], home)
    expect(b).toMatchObject({
      kind: 'interested',
      title: '3 asesores quieren ayudarte a vender tu casa en Castilla',
      line: 'Rosa, Miguel y Jorge. Tú eliges a uno, o a ninguno.',
    })
  })

  it('one offer, on a rental', () => {
    const b = asesorBanner({ status: 'active', wantsRealtorHelp: true, currentClaimsCount: 1 }, [MIGUEL], { ...home, propertyType: 'departamento', isRental: true })
    expect(b).toMatchObject({ title: '1 asesor quiere ayudarte a alquilar tu departamento en Castilla', line: 'Miguel. Tú eliges a uno, o a ninguno.' })
  })

  it('who declined is not counted', () => {
    const b = asesorBanner({ status: 'active', wantsRealtorHelp: true, declinedRealtorIds: ['r'] }, [MIGUEL, ROSA], home)
    expect(b).toMatchObject({ title: '1 asesor quiere ayudarte a vender tu casa en Castilla' })
  })

  it('nothing for a listing off the map, with help off and no asesor, or with nobody interested', () => {
    expect(asesorBanner({ status: 'deactivated', assignedRealtorId: 'm', assignmentStatus: 'accepted' }, [MIGUEL], home)).toBeNull()
    expect(asesorBanner({ status: 'active', wantsRealtorHelp: false }, [MIGUEL], home)).toBeNull()
    expect(asesorBanner({ status: 'active', wantsRealtorHelp: true }, [], home)).toBeNull()
  })

  it('chosen but his offer unreadable: "Tu asesor", never an empty name', () => {
    const b = asesorBanner({ status: 'active', assignedRealtorId: 'zz', assignmentStatus: 'accepted' }, [], home)
    expect(b).toMatchObject({ kind: 'chosen', title: 'Trabajas con tu asesor en tu casa en Castilla', line: 'Tu asesor recibe los mensajes de compradores.' })
  })
})

describe('Ninguno por ahora — closes the banner, until someone new offers', () => {
  it('the key is the set of offers, in any order', () => {
    expect(dismissKey([ROSA, MIGUEL])).toBe(dismissKey([MIGUEL, ROSA]))
  })

  it('closed for the same offers; open again when a new asesor offers', () => {
    const saved = dismissKey([MIGUEL, ROSA])
    expect(isDismissed(saved, [ROSA, MIGUEL])).toBe(true)
    expect(isDismissed(saved, [MIGUEL, ROSA, JORGE])).toBe(false)
    expect(isDismissed(null, [MIGUEL])).toBe(false)
  })
})

describe('orderClaims — the app\'s order (review round 1)', () => {
  it('after her asesor, first come first served', () => {
    const c = (realtorId: string, daysAgo: number) => ({
      id: realtorId, realtorId, realtorName: realtorId, realtorBusinessName: '', realtorPhone: '', claimedAt: new Date(Date.now() - daysAgo * 86400000),
    })
    const { active } = orderClaims([c('max', 1), c('miguel', 2), c('rosa', 5)], {})
    expect(active.map((x) => x.realtorId)).toEqual(['rosa', 'miguel', 'max'])
    const chosen = orderClaims([c('max', 1), c('miguel', 2), c('rosa', 5)], { assignedRealtorId: 'max', assignmentStatus: 'accepted' })
    expect(chosen.active.map((x) => x.realtorId)).toEqual(['max', 'rosa', 'miguel'])
  })
})
