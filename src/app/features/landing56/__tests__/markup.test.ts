// The page's words are checked against what the product is, so a sentence cannot drift into a claim that is not true.
import { readFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, it, expect } from 'vitest'
import { PRICES } from '@/app/features/inmobiliaria/lib/joinPay'
import { approxSoles, formatUsd } from '@/app/components/ui/PaymentReview'

const dir = resolve(__dirname, '..')
const html = readFileSync(resolve(dir, 'engine/markup.html'), 'utf8')
const text = html.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ')

describe('the landing markup', () => {
  it('has its headline as real text (search engines and no-WebGL browsers read it)', () => {
    expect(html).toMatch(/<h1>El hogar del<br> mercado inmobiliario\.<\/h1>/)
    expect(text).toContain('Encuentra propiedades de distintas inmobiliarias, asesores y propietarios en un solo lugar.')
  })
  it('says «asesor», never «agente»', () => expect(text).not.toMatch(/\bagentes?\b/i))
  it('makes no claim the product facts forbid', () => {
    expect(text).not.toMatch(/alertas cuando aparezca/i) // no alerts for new listings exist
    expect(text).not.toMatch(/verificad[ao]s?/i)
    expect(text).not.toMatch(/miles de|el mejor|la mejor/i)
  })
  it('shows the prices the product charges (same source as the site)', () => {
    expect(text).toContain(formatUsd(PRICES.negocio))
    expect(text).toContain(`${formatUsd(PRICES.extra)} por asesor adicional al mes (${approxSoles(PRICES.extra)})`)
    expect(text).toContain(`${formatUsd(PRICES.asistente)} por asesor al mes · ${approxSoles(PRICES.asistente)}`)
    expect(text).toContain(`${formatUsd(4.99)} aprox. S/. ${approxSoles(4.99).replace('aprox. S/. ', '')} · Un solo pago · IGV incluido`)
  })
  it('keeps its examples labelled as examples', () => {
    expect(text).toContain('Propiedades y precios de ejemplo')
    expect(text).toContain('Son personas de ejemplo')
    expect(text).toContain('Datos de ejemplo')
  })
  it('shows no face: the example asesores are initials', () => {
    expect(html).not.toMatch(/lucia|diego\.webp|pedro\.webp/)
    expect((html.match(/class="avatar"/g) ?? []).length).toBe(3)
  })
  it('points at the website\'s own routes, never at an absolute oqupa.com address', () => {
    expect(html).not.toMatch(/href="https?:\/\/oqupa\.com/)
    const routes = [...html.matchAll(/href="(\/[^"]*)"/g)].map((m) => m[1])
    expect(new Set(routes)).toEqual(new Set(['/app/listings/new', '/app/pagina', '/app/inmobiliaria/crear', '/app/asistente', '/explorar', '/guardados', '/privacy', '/terms', '/reportar']))
  })
  it('every picture it names is in the folder', () => {
    for (const m of html.matchAll(/@img\/([\w.-]+)/g)) expect(existsSync(resolve(dir, 'engine/img', m[1] as string)), m[1]).toBe(true)
  })
  it('every in-page link has its place', () => {
    const ids = new Set([...html.matchAll(/id="([^"]+)"/g)].map((m) => m[1]))
    ids.add('barra')
    for (const m of html.matchAll(/href="#([^"]+)"/g)) expect(ids.has(m[1]), m[1]).toBe(true)
  })
})
