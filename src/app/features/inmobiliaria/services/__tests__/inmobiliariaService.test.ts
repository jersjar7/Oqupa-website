// ACC-03 on the website — the two server calls behind "Crear mi inmobiliaria".
//   lookupRuc   {warm: true} on open (fire and forget), then {ruc} once per
//               distinct valid RUC. Answers found / not_found / invalid /
//               unavailable; throws resource-exhausted (a Spanish message)
//               and unauthenticated.
//   runCommand  inmobiliaria.create, target the person themself, client web.
// Neither function ever throws to the screen. Every RUC and company is made up.
import { describe, it, expect, vi, beforeEach } from 'vitest'

const callable = vi.fn()
const httpsCallable = vi.fn((..._args: unknown[]) => callable)
vi.mock('firebase/functions', () => ({
  getFunctions: (_app: unknown, region: string) => ({ region }),
  httpsCallable: (...args: unknown[]) => httpsCallable(...args),
}))

import {
  warmRucLookup, lookupRuc, createInmobiliaria, CREATE_FAILED, SIGNED_OUT,
} from '../inmobiliariaService'

const RUC = '20999999957'
const KEY = 'k-1234567890abcdef'
const httpsError = (code: string, message: string) => Object.assign(new Error(message), { code: `functions/${code}` })

beforeEach(() => {
  callable.mockReset()
  httpsCallable.mockClear()
})

describe('warmRucLookup', () => {
  it('asks lookupRuc to warm up, in southamerica-east1', async () => {
    callable.mockResolvedValue({ data: { state: 'warm' } })
    await warmRucLookup()
    expect(httpsCallable).toHaveBeenCalledWith({ region: 'southamerica-east1' }, 'lookupRuc')
    expect(callable).toHaveBeenCalledWith({ warm: true })
  })

  it('ignores every failure', async () => {
    callable.mockRejectedValue(httpsError('internal', 'x'))
    await expect(warmRucLookup()).resolves.toBeUndefined()
  })
})

describe('lookupRuc', () => {
  it('sends the RUC only', async () => {
    callable.mockResolvedValue({ data: { state: 'not_found', padronDate: '2026-12-10' } })
    await lookupRuc(RUC)
    expect(httpsCallable).toHaveBeenCalledWith({ region: 'southamerica-east1' }, 'lookupRuc')
    expect(callable).toHaveBeenCalledWith({ ruc: RUC })
  })

  it('found → the SUNAT facts, typed', async () => {
    callable.mockResolvedValue({ data: {
      state: 'found', ruc: RUC, legalName: 'BRISA DEL VALLE INMOBILIARIA S.A.C.', estado: 'ACTIVO', condicion: 'HABIDO',
      active: true, habido: true, goodStanding: true, padronDate: '2026-12-10',
    } })
    await expect(lookupRuc(RUC)).resolves.toEqual({
      state: 'found', ruc: RUC, legalName: 'BRISA DEL VALLE INMOBILIARIA S.A.C.', estado: 'ACTIVO', condicion: 'HABIDO',
      active: true, habido: true, goodStanding: true,
    })
  })

  it('found but not active', async () => {
    callable.mockResolvedValue({ data: {
      state: 'found', ruc: RUC, legalName: 'CASAS ARENA SAC', estado: 'BAJA DE OFICIO', condicion: 'NO HABIDO',
      active: false, habido: false, goodStanding: false, padronDate: '2026-12-10',
    } })
    const r = await lookupRuc(RUC)
    expect(r).toMatchObject({ state: 'found', active: false, habido: false, estado: 'BAJA DE OFICIO' })
  })

  it('found without a legal name reads as unavailable (never shows an empty card)', async () => {
    callable.mockResolvedValue({ data: { state: 'found', ruc: RUC, active: true } })
    await expect(lookupRuc(RUC)).resolves.toEqual({ state: 'unavailable', reason: 'error' })
  })

  it('not_found', async () => {
    callable.mockResolvedValue({ data: { state: 'not_found', padronDate: '2026-12-10' } })
    await expect(lookupRuc(RUC)).resolves.toEqual({ state: 'not_found' })
  })

  it.each(['format', 'prefix', 'check_digit'])('invalid (%s)', async (reason) => {
    callable.mockResolvedValue({ data: { state: 'invalid', reason } })
    await expect(lookupRuc(RUC)).resolves.toEqual({ state: 'invalid', reason })
  })

  it.each(['off', 'phone_required', 'not_ready', 'error', 'stale'])('unavailable (%s)', async (reason) => {
    callable.mockResolvedValue({ data: { state: 'unavailable', reason } })
    await expect(lookupRuc(RUC)).resolves.toEqual({ state: 'unavailable', reason })
  })

  it('an unknown unavailable reason reads as error', async () => {
    callable.mockResolvedValue({ data: { state: 'unavailable', reason: 'something_new' } })
    await expect(lookupRuc(RUC)).resolves.toEqual({ state: 'unavailable', reason: 'error' })
  })

  it('an answer it does not know reads as unavailable error', async () => {
    callable.mockResolvedValue({ data: { state: 'warm' } })
    await expect(lookupRuc(RUC)).resolves.toEqual({ state: 'unavailable', reason: 'error' })
    callable.mockResolvedValue({ data: null })
    await expect(lookupRuc(RUC)).resolves.toEqual({ state: 'unavailable', reason: 'error' })
  })

  it('too many lookups → the server\'s Spanish sentence, as is', async () => {
    callable.mockRejectedValue(httpsError('resource-exhausted', 'Hiciste muchas consultas. Prueba en unos minutos.'))
    await expect(lookupRuc(RUC)).resolves.toEqual({
      state: 'unavailable', reason: 'limit', message: 'Hiciste muchas consultas. Prueba en unos minutos.',
    })
  })

  it('too many lookups without a message → no message', async () => {
    callable.mockRejectedValue(httpsError('resource-exhausted', ''))
    await expect(lookupRuc(RUC)).resolves.toEqual({ state: 'unavailable', reason: 'limit' })
  })

  it('signed out → "Inicia sesión para continuar."', async () => {
    callable.mockRejectedValue(httpsError('unauthenticated', 'whatever the server said'))
    await expect(lookupRuc(RUC)).resolves.toEqual({ state: 'unavailable', reason: 'signed_out', message: SIGNED_OUT })
    expect(SIGNED_OUT).toBe('Inicia sesión para continuar.')
  })

  it('any other failure → unavailable error', async () => {
    callable.mockRejectedValue(new Error('network'))
    await expect(lookupRuc(RUC)).resolves.toEqual({ state: 'unavailable', reason: 'error' })
  })
})

describe('createInmobiliaria (inmobiliaria.create)', () => {
  const create = () => createInmobiliaria({ uid: 'me', ruc: RUC, name: '  Brisa del Valle  ', idempotencyKey: KEY })

  it('sends the pinned envelope from the web, the name trimmed', async () => {
    callable.mockResolvedValue({ data: { status: 'applied', eventId: 'e1', inmId: 'inm1', name: 'Brisa del Valle' } })
    await create()
    expect(httpsCallable).toHaveBeenCalledWith({ region: 'southamerica-east1' }, 'runCommand')
    expect(callable).toHaveBeenCalledWith({
      command: 'inmobiliaria.create',
      accountKey: 'me',
      target: { kind: 'user', id: 'me' },
      args: { ruc: RUC, name: 'Brisa del Valle' },
      idempotencyKey: KEY,
      client: { app: 'web' },
    })
  })

  it('applied → the new inmobiliaria and its name', async () => {
    callable.mockResolvedValue({ data: { status: 'applied', eventId: 'e1', inmId: 'inm1', name: 'Brisa del Valle' } })
    await expect(create()).resolves.toEqual({ ok: true, inmId: 'inm1', name: 'Brisa del Valle' })
  })

  it('applied without a name → the name that was sent', async () => {
    callable.mockResolvedValue({ data: { status: 'applied', inmId: 'inm1' } })
    await expect(create()).resolves.toEqual({ ok: true, inmId: 'inm1', name: 'Brisa del Valle' })
  })

  it('applied without an id → still created (the person sees success)', async () => {
    callable.mockResolvedValue({ data: { status: 'applied', name: 'Brisa del Valle' } })
    await expect(create()).resolves.toEqual({ ok: true, inmId: null, name: 'Brisa del Valle' })
  })

  it.each([
    ['phone_required', 'forbidden', 'Verifica tu número de celular para crear una inmobiliaria.'],
    ['already_member', 'forbidden', 'Ya eres parte de una inmobiliaria.'],
    ['ruc_invalid', 'invalid', 'Ese RUC no es válido. Revisa los números.'],
    ['name', 'invalid', 'Escribe un nombre de 2 a 80 caracteres.'],
    ['ruc_inactive', 'invalid', 'Este RUC no está activo en SUNAT.'],
  ])('refused %s → its code, reason and Spanish message', async (reason, code, message) => {
    callable.mockResolvedValue({ data: { status: 'refused', refusal: { code, message, reason } } })
    await expect(create()).resolves.toEqual({ ok: false, thrown: false, code, reason, message, claim: null })
  })

  it('ruc_taken → the claim card\'s facts', async () => {
    callable.mockResolvedValue({ data: {
      status: 'refused',
      refusal: { code: 'invalid', message: 'RUC ya registrado.', reason: 'ruc_taken' },
      claim: { name: 'Casas Arena', logoKey: 'agency-logos/x/1.webp', verified: true },
    } })
    await expect(create()).resolves.toEqual({
      ok: false, thrown: false, code: 'invalid', reason: 'ruc_taken', message: 'RUC ya registrado.',
      claim: { name: 'Casas Arena', logoKey: 'agency-logos/x/1.webp', verified: true },
    })
  })

  it('ruc_taken with a malformed claim → a claim with safe defaults', async () => {
    callable.mockResolvedValue({ data: {
      status: 'refused', refusal: { code: 'invalid', message: 'RUC ya registrado.', reason: 'ruc_taken' },
      claim: { name: 'Casas Arena', logoKey: 7, verified: 'yes' },
    } })
    const r = await create()
    expect(r).toMatchObject({ reason: 'ruc_taken', claim: { name: 'Casas Arena', logoKey: null, verified: false } })
  })

  it('a gateway refusal without a reason → code and message, no reason', async () => {
    callable.mockResolvedValue({ data: { status: 'refused', refusal: { code: 'rate_limited', message: 'Espera un momento.' } } })
    await expect(create()).resolves.toEqual({
      ok: false, thrown: false, code: 'rate_limited', reason: null, message: 'Espera un momento.', claim: null,
    })
  })

  it('a refusal without a message → the generic sentence', async () => {
    callable.mockResolvedValue({ data: { status: 'refused', refusal: { code: 'not_available' } } })
    await expect(create()).resolves.toMatchObject({ ok: false, thrown: false, code: 'not_available', message: CREATE_FAILED })
  })

  it('a thrown error or timeout → the retry sentence, marked thrown', async () => {
    callable.mockRejectedValue(new Error('deadline-exceeded'))
    await expect(create()).resolves.toEqual({
      ok: false, thrown: true, code: 'error', reason: null, message: CREATE_FAILED, claim: null,
    })
    expect(CREATE_FAILED).toBe('No pudimos crear la inmobiliaria. Vuelve a intentarlo.')
  })

  it('an answer it does not know → the retry sentence, marked thrown', async () => {
    callable.mockResolvedValue({ data: { status: 'weird' } })
    await expect(create()).resolves.toMatchObject({ ok: false, thrown: true, message: CREATE_FAILED })
  })
})
