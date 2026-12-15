import { describe, it, expect } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import {
  PEOPLE,
  TEAM_EMAILS,
  TEAM_AREAS,
  TEAM_AREA_LABELS,
  emailsWith,
  canAccess,
  type AccessArea,
} from '../people'

/**
 * TEAM-01 (platform spec 17 §2): the team tools' access areas. Each is granted
 * on its own; holding the team, Números or the dev board grants none of them.
 * The rules hold a generated copy (npm run access:sync) and the server another
 * (team-roster.js, checked by Oqupa-Platform's check-team-emails.mjs).
 */
const NEW_AREAS: AccessArea[] = [
  'identity', 'verification', 'reclamos', 'moderation', 'privacy', 'whatsapp', 'supervision', 'sales',
]

const RULES_PATH = resolve(__dirname, '../../../../../..', 'firestore.rules')
const RULES = existsSync(RULES_PATH) ? readFileSync(RULES_PATH, 'utf8') : null
const STORAGE_PATH = resolve(__dirname, '../../../../../..', 'storage.rules')
const STORAGE = existsSync(STORAGE_PATH) ? readFileSync(STORAGE_PATH, 'utf8') : null

const JERSON = 'admin@oqupa.com'
const BRANKO = 'bbarba@oqupa.com'

describe('the team tools areas', () => {
  it('are exactly the eight of the plan, each with its screen name', () => {
    expect([...TEAM_AREAS].sort()).toEqual([...NEW_AREAS].sort())
    expect(TEAM_AREA_LABELS).toEqual({
      identity: 'Identidad',
      verification: 'Verificar',
      reclamos: 'Reclamos',
      moderation: 'Moderar',
      privacy: 'Privacidad',
      whatsapp: 'WhatsApp',
      supervision: 'Supervisión',
      sales: 'Ventas',
    })
  })

  it('the team itself did not change: the same 12 accounts', () => {
    expect(TEAM_EMAILS).toEqual([
      'admin@oqupa.com', 'bbarba@oqupa.com', 'becjanmor@gmail.com', 'godoy.degs@gmail.com',
      'hrn.mv11@gmail.com', 'jersondevs+appstore@gmail.com', 'jersondevs@gmail.com',
      'kadenthecanadian@gmail.com', 'kennethtquintana@gmail.com', 'libardo.pico26@gmail.com',
      'samuelsotointernational@gmail.com', 'sarahwalkerdev@gmail.com',
    ])
  })

  it('Jerson holds every area; Branko holds Ventas only; nobody else holds any', () => {
    for (const area of NEW_AREAS) {
      const expected = area === 'sales' ? [JERSON, BRANKO] : [JERSON]
      expect(emailsWith(area)).toEqual(expected.sort())
    }
  })

  it('Identidad is the smallest group: one person', () => {
    expect(emailsWith('identity')).toHaveLength(1)
  })

  it('being on the dev board, Números, Contenido or Usuarios grants no team area', () => {
    for (const p of PEOPLE) {
      if (p.email === JERSON) continue
      for (const area of NEW_AREAS) {
        if (area === 'sales' && p.email === BRANKO) continue
        expect(canAccess(p.email, area), `${p.email} / ${area}`).toBe(false)
      }
    }
    // Branko keeps contacts and gains only Ventas.
    expect(canAccess(BRANKO, 'contacts')).toBe(true)
    expect(canAccess(BRANKO, 'identity')).toBe(false)
  })

  it('the personal and App Store review accounts stay without any area', () => {
    for (const email of ['jersondevs@gmail.com', 'jersondevs+appstore@gmail.com']) {
      expect(PEOPLE.find((p) => p.email === email)?.access).toEqual([])
    }
  })

  it('refuses strangers, empty and case-variant spoofs are matched case-insensitively', () => {
    for (const area of NEW_AREAS) {
      expect(canAccess('stranger@example.com', area)).toBe(false)
      expect(canAccess(undefined, area)).toBe(false)
      expect(canAccess('', area)).toBe(false)
    }
    expect(canAccess('ADMIN@oqupa.com', 'identity')).toBe(true)
  })
})

function emailsInBlock(source: string, area: string): string[] {
  const block = source.match(
    new RegExp(`>>> GENERATED ACCESS:${area}\\b[\\s\\S]*?<<< GENERATED ACCESS:${area}\\b`),
  )
  if (!block) throw new Error(`No generated block for "${area}"`)
  return [...block[0].matchAll(/'([a-z0-9._%+-]+@[a-z0-9.-]+)'/g)].map((m) => m[1]!).sort()
}

describe.skipIf(RULES === null)('the team areas are generated into firestore.rules', () => {
  for (const area of NEW_AREAS) {
    it(`${area}: the rules list equals people.ts and requires a verified email`, () => {
      expect(emailsInBlock(RULES!, area)).toEqual(emailsWith(area))
      const block = RULES!.match(
        new RegExp(`>>> GENERATED ACCESS:${area}\\b[\\s\\S]*?<<< GENERATED ACCESS:${area}\\b`),
      )![0]
      expect(block).toContain('request.auth.token.email_verified == true')
    })
  }
})

describe.skipIf(STORAGE === null)('storage.rules carries none of the team areas', () => {
  it('no team area block in storage.rules', () => {
    for (const area of NEW_AREAS) expect(STORAGE!).not.toContain(`GENERATED ACCESS:${area}`)
  })
})
