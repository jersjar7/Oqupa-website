// DISC-25 — what the public inmobiliaria page, the asesor profile and Modo
// vitrina read, and the few rules they apply on top of the server's.
//
// Everything public here is written by the server only (ACC-07, ACC-08;
// platform spec 03 §1.1, §1.3, §1.6, §4.2): `inmobiliarias/{id}` (name, logo,
// about, districts, RUC verdict — never the RUC number or legal name, which
// live in its private/legal), `inmobiliariaFeeds/{id}` (which listings the page
// shows, which ones Modo vitrina rotates, whether the Negocio extras are on,
// the page address and the short code), `asesorProfiles/{uid}` and
// `slugs/{slug}`. The parsers below keep only the fields a page shows, so a
// field added to those documents later never reaches the screen by accident.
import { slugError } from '@/app/features/inmobiliaria/lib/pageAddress'
import type { Listing } from '@/types/listing'
import { parsePublicRating, type PublicRating } from '@/app/features/ratings/ratingsLib'
import { publishedAbout } from '@/app/features/asesorProfile/lib/asesorProfileLib'

export interface PublicCompany {
  id: string
  name: string
  /** The current page address, when it is a valid one. */
  slug: string | null
  about: string
  logoKey: string | null
  coverKey: string | null
  districts: string[]
  /** The page's public WhatsApp, as digits wa.me takes (51 + 9 digits). */
  whatsapp: string | null
  rucVerified: boolean
  /** The year the inmobiliaria joined Oqupa ("En Oqupa desde"). */
  sinceYear: number | null
  /** Modo vitrina's settings (NEG-22, «Tu página y QR»), the defaults when never set. */
  vitrina: VitrinaSettings
}

// --- Modo vitrina's settings (NEG-22) --------------------------------------------
// Written by inmobiliaria.updateProfile (an admin, server-checked); the same
// values and defaults as lib/company-page-edit.js on the server.
export type VitrinaShow = 'todas' | 'venta' | 'alquiler'
export interface VitrinaSettings {
  on: boolean
  show: VitrinaShow
  seconds: number
}
export const VITRINA_SHOW: readonly VitrinaShow[] = ['todas', 'venta', 'alquiler']
export const VITRINA_SECONDS: readonly number[] = [8, 12, 20, 30]
export const VITRINA_DEFAULT: VitrinaSettings = { on: true, show: 'todas', seconds: 12 }

/** The stored settings, the defaults for anything missing or broken. */
export function vitrinaOf(v: unknown): VitrinaSettings {
  const o = v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {}
  return {
    on: typeof o.on === 'boolean' ? o.on : VITRINA_DEFAULT.on,
    show: VITRINA_SHOW.includes(o.show as VitrinaShow) ? (o.show as VitrinaShow) : VITRINA_DEFAULT.show,
    seconds: typeof o.seconds === 'number' && VITRINA_SECONDS.includes(o.seconds) ? o.seconds : VITRINA_DEFAULT.seconds,
  }
}

export interface CompanyFeed {
  public: boolean
  slug: string | null
  shortCode: string | null
  listingIds: string[]
  listingCount: number
  vitrinaIds: string[]
  /** Negocio active or in grace: cover, Su equipo, Modo vitrina (03 §6.2). */
  extras: boolean
}

export interface AsesorProfile {
  uid: string
  name: string
  photoKey: string | null
  slug: string | null
  districts: string[]
  inmId: string | null
  inmName: string | null
  inmSlug: string | null
  listingIds: string[]
  listingCount: number
  /** Only a number TEAM-04 confirmed reaches the profile (03 §4.2). */
  mvcsNumber: string | null
  /** «Sobre mí» (PRO-03/PRO-16), as the server published it; none when he wrote none. */
  about?: string | null
  /** His public stars (RATE-03, ADR-084): only from 5 people; null before. */
  rating?: PublicRating | null
}

export interface SlugRecord {
  kind: 'inmobiliaria' | 'asesor'
  /** null: a retired address (its person deleted the account) — not found. */
  targetId: string | null
  current: boolean
}

const ID_RE = /^[A-Za-z0-9_-]{1,128}$/
const INM_ID_RE = /^[A-Za-z0-9-]{1,120}$/
const CODE_RE = /^[2-9a-hjkmnp-z]{7}$/
const KEY_RE = /^[A-Za-z0-9/_.-]{1,300}$/
const PUBLIC_STATUSES = ['active', 'sin_titular']

const isPlain = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const str = (v: unknown, max = 2000): string => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const optStr = (v: unknown, max = 2000): string | null => str(v, max) || null
const ids = (v: unknown, max: number): string[] =>
  Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string' && ID_RE.test(x)))].slice(0, max) : []
const count = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0)
const yearOf = (t: unknown): number | null => {
  const d = t && typeof t === 'object' && 'toDate' in t ? (t as { toDate: () => Date }).toDate() : t instanceof Date ? t : null
  const y = d ? d.getFullYear() : NaN
  return Number.isFinite(y) && y > 2000 ? y : null
}
/** An R2 key or one of our own image addresses; anything else is dropped. */
const imageKey = (v: unknown): string | null => {
  const s = str(v, 300)
  if (!s) return null
  if (s.startsWith('https://')) return /^https:\/\/(images|images-staging)\.oqupa\.com\//.test(s) ? s : null
  return KEY_RE.test(s) && !s.includes('..') ? s : null
}

/** A page address a page may be served at: the server's own shape and reserved words. */
export function isPageSlug(s: unknown): s is string {
  return typeof s === 'string' && slugError(s) === null
}

export const isListingId = (s: unknown): s is string => typeof s === 'string' && ID_RE.test(s)
export const isInmId = (s: unknown): s is string => typeof s === 'string' && INM_ID_RE.test(s)
export const isShortCode = (s: unknown): s is string => typeof s === 'string' && CODE_RE.test(s)

/** The WhatsApp digits wa.me takes: a Peruvian mobile (9 digits starting with 9), with or without 51. */
export function whatsappDigits(v: unknown): string | null {
  const d = str(v, 40).replace(/[\s()+-]/g, '')
  if (/^9\d{8}$/.test(d)) return `51${d}`
  if (/^519\d{8}$/.test(d)) return d
  return null
}

/** The public part of `inmobiliarias/{id}`, or null when it is not a public page (closed, review, unreadable). */
export function parseCompany(id: string, data: unknown): PublicCompany | null {
  if (!isInmId(id) || !isPlain(data)) return null
  if (!PUBLIC_STATUSES.includes(data.status as string) || data.reviewAccount !== false) return null
  const name = str(data.name, 120)
  if (!name) return null
  const rv = data.rucVerified
  return {
    id,
    name,
    slug: isPageSlug(data.slug) ? data.slug : null,
    about: str(data.about, 1200),
    logoKey: imageKey(data.logoKey),
    coverKey: imageKey(data.coverKey),
    districts: Array.isArray(data.districts) ? data.districts.filter((c): c is string => typeof c === 'string').slice(0, 65) : [],
    whatsapp: whatsappDigits(data.whatsappDisplay),
    rucVerified: isPlain(rv) && rv.state === 'verified',
    sinceYear: yearOf(data.createdAt),
    vitrina: vitrinaOf(data.vitrina),
  }
}

export function parseFeed(data: unknown): CompanyFeed | null {
  if (!isPlain(data) || data.public !== true) return null
  const listingIds = ids(data.listingIds, 300)
  return {
    public: true,
    slug: isPageSlug(data.slug) ? data.slug : null,
    shortCode: isShortCode(data.shortCode) ? data.shortCode : null,
    listingIds,
    listingCount: Math.max(count(data.listingCount), listingIds.length),
    vitrinaIds: ids(data.vitrinaIds, 60).filter((x) => listingIds.includes(x)),
    extras: data.extras === true,
  }
}

/** `asesorProfiles/{uid}`; null for a review person's profile (only he reads it) or a broken one. */
export function parseProfile(uid: string, data: unknown): AsesorProfile | null {
  if (!isListingId(uid) || !isPlain(data) || data.reviewAccount !== false) return null
  if (typeof data.uid === 'string' && data.uid !== uid) return null
  const name = str(data.name, 120)
  if (!name) return null
  const mvcs = data.mvcs
  const inmId = isInmId(data.inmId) ? data.inmId : null
  return {
    uid,
    name,
    photoKey: imageKey(data.photoKey),
    slug: isPageSlug(data.slug) ? data.slug : null,
    districts: Array.isArray(data.districts) ? data.districts.filter((c): c is string => typeof c === 'string').slice(0, 65) : [],
    inmId,
    inmName: inmId ? optStr(data.inmName, 120) : null,
    inmSlug: inmId && isPageSlug(data.inmSlug) ? data.inmSlug : null,
    listingIds: ids(data.listingIds, 200),
    listingCount: Math.max(count(data.listingCount), ids(data.listingIds, 200).length),
    mvcsNumber: isPlain(mvcs) && mvcs.state === 'confirmado' && /^[0-9A-Za-z-]{1,20}$/.test(str(mvcs.number, 20)) ? str(mvcs.number, 20) : null,
    about: publishedAbout(data.about),
    rating: parsePublicRating(data.rating),
  }
}

export function parseSlug(data: unknown): SlugRecord | null {
  if (!isPlain(data)) return null
  if (data.kind !== 'inmobiliaria' && data.kind !== 'asesor') return null
  const retired = data.retired === true || data.targetId === null
  const targetId = retired ? null : typeof data.targetId === 'string' ? data.targetId : null
  if (!retired && !targetId) return null
  return { kind: data.kind, targetId, current: data.current === true }
}

// --- addresses ---------------------------------------------------------------

/** The page's address on this site: its slug, else by id. */
export const companyPath = (c: Pick<PublicCompany, 'id' | 'slug'>): string => (c.slug ? `/${c.slug}` : `/inmobiliaria/${c.id}`)
export const vitrinaPath = (c: Pick<PublicCompany, 'id'>): string => `/inmobiliaria/${c.id}/vitrina`
export const asesorPath = (slug: string): string => `/a/${slug}`

/** The link printed and shared: the short link when there is one, else the page itself. */
export function shareLink(origin: string, c: Pick<PublicCompany, 'id' | 'slug'>, feed: Pick<CompanyFeed, 'shortCode'> | null): string {
  return feed?.shortCode ? `${origin}/i/${feed.shortCode}` : `${origin}${companyPath(c)}`
}
/** What the page's QR encodes — the same text as the server's printed QR (`/qr/i/<code>.png`). */
export function pageQrText(origin: string, c: Pick<PublicCompany, 'id' | 'slug'>, feed: Pick<CompanyFeed, 'shortCode'> | null): string {
  return feed?.shortCode ? `${origin}/i/${feed.shortCode}?qr=1` : `${origin}${companyPath(c)}`
}
/** The address people read under the name: oqupa.com/sol-del-norte. */
export function displayAddress(origin: string, c: Pick<PublicCompany, 'id' | 'slug'>): string {
  return `${origin.replace(/^https?:\/\//, '')}${companyPath(c)}`
}

/**
 * Modo vitrina's QR for one listing: always this site's own listing page, never
 * an address taken from data. The share tags count it as a QR arrival (AN-05a).
 */
export function vitrinaQrText(origin: string, listingId: string): string | null {
  if (!isListingId(listingId)) return null
  return `${origin}/property/${listingId}?utm_source=share&utm_medium=qr&utm_content=vitrina`
}

/** This site's origin: oqupa.com for www too, else where the page is served (staging, local). */
export function siteOrigin(loc: Pick<Location, 'origin' | 'hostname'> = window.location): string {
  return loc.hostname === 'oqupa.com' || loc.hostname === 'www.oqupa.com' ? 'https://oqupa.com' : loc.origin
}

// --- «Volver a Sol del Norte» -------------------------------------------------

/** Router state a listing opened from an inmobiliaria's page carries. Never in the address, so a link cannot forge it. */
export interface FromCompany {
  fromCompany: { inmId: string; name: string; path: string }
}

export function fromCompanyState(c: Pick<PublicCompany, 'id' | 'name' | 'slug'>): FromCompany {
  return { fromCompany: { inmId: c.id, name: c.name, path: companyPath(c) } }
}

/**
 * The back link of a listing opened from an inmobiliaria's page — only when the
 * listing really is that inmobiliaria's, and only to one of our own page paths.
 */
export function companyBack(state: unknown, listing: Pick<Listing, 'inmId'> | null | undefined): { name: string; path: string } | null {
  const from = isPlain(state) && isPlain(state.fromCompany) ? state.fromCompany : null
  if (!from || !listing?.inmId || from.inmId !== listing.inmId) return null
  const name = str(from.name, 120)
  const path = typeof from.path === 'string' ? from.path : ''
  const pathOk = path === `/inmobiliaria/${listing.inmId}` || (path.startsWith('/') && isPageSlug(path.slice(1)))
  return name && pathOk ? { name, path } : null
}

// --- words ---------------------------------------------------------------------

export const propertiesWord = (n: number) => (n === 1 ? '1 propiedad' : `${n} propiedades`)
export const asesoresWord = (n: number) => (n === 1 ? '1 asesor' : `${n} asesores`)

/** «Venta y alquiler», «Venta», «Alquiler», or null with no listing. */
export function operationsWord(ops: readonly ('venta' | 'alquiler' | string)[]): string | null {
  const v = ops.includes('venta')
  const a = ops.includes('alquiler')
  return v && a ? 'Venta y alquiler' : v ? 'Venta' : a ? 'Alquiler' : null
}

/** "Piura · Castilla", at most three names then «y N más». */
export function placesLine(names: readonly string[], max = 3): string {
  if (names.length <= max) return names.join(' · ')
  return `${names.slice(0, max).join(' · ')} y ${names.length - max} más`
}

/** Who is on the team, as the page can know it: the asesores in charge of its listings whose profile names this inmobiliaria. */
export function teamOf(
  inmId: string,
  repUids: readonly (string | null | undefined)[],
  profiles: ReadonlyMap<string, AsesorProfile | null>,
): AsesorProfile[] {
  const seen = new Set<string>()
  const out: AsesorProfile[] = []
  for (const uid of repUids) {
    if (!uid || seen.has(uid)) continue
    seen.add(uid)
    const p = profiles.get(uid)
    if (p && p.inmId === inmId && p.slug) out.push(p)
  }
  return out.sort((a, b) => b.listingCount - a.listingCount || a.name.localeCompare(b.name, 'es'))
}

const LINKING = new Set(['de', 'del', 'la', 'las', 'los', 'el', 'y', 'e', 'en', 'sac', 's.a.c.', 'eirl', 'srl'])
/** The words an agency's initials come from: «Sol del Norte» → «Sol Norte» (SN, as the concept draws it). */
export function initialsName(name: string): string {
  const words = name.split(/\s+/).filter((w) => w && !LINKING.has(w.toLowerCase()))
  return words.length ? words.join(' ') : name
}
