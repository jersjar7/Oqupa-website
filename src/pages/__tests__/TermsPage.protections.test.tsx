// @vitest-environment jsdom
// The terms protect the company the way large marketplaces' terms do (Jerson,
// 2026-11-28), while every product fact stays true and Peruvian consumers'
// mandatory rights are preserved.
import { describe, it, expect, vi } from 'vitest'
import { render } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

vi.mock('@/hooks/useDocumentMeta', () => ({ useDocumentMeta: () => {} }))
import TermsPage from '../TermsPage'

const text = () => {
  const { container } = render(<MemoryRouter><TermsPage /></MemoryRouter>)
  return container.textContent!.replace(/\s+/g, ' ')
}

describe('TermsPage — protections', () => {
  it.each([
    ['Oqupa is not a party to deals between users', /no es parte de ningún acuerdo, operación, visita o pago entre usuarios/],
    ['verifications are not identity guarantees', /no confirman la identidad de una persona ni la veracidad de sus anuncios/],
    ['a broad licence over listing content, including advertising', /sublicenciable .*incluidos sitios web, redes sociales y publicidad/],
    // F-11 (2026-12-12): suspension is tied to grounds, with notice and a refund when
    // there was no breach — the form Ley 29571 art. 50 / Código Civil art. 1398 let stand.
    ['moderation and feature limits, account suspension on stated grounds', /limitar el uso de funciones .*suspender o cerrar cuentas cuando incumplan estos Términos o la ley/],
    ['the team may contact users', /cualquier miembro de su equipo, puede contactarte/],
    ['a boost guarantees no result', /Un destacado no garantiza contactos, visitas, ventas, alquileres ni ningún otro resultado/],
    ['agents are independent', /Los asesores son profesionales independientes/],
    ['a liability cap with an amount', /cien dólares estadounidenses \(US\$ 100\)/],
    ['indemnity', /mantener indemnes a Oqupa LLC/],
    ['app stores are not parties', /no con Apple ni con Google/],
    ['no scraping or automated agents', /Extraer datos de forma automatizada o usar robots, programas o agentes de inteligencia artificial/],
    ['an approved agent is not vetted or endorsed by Oqupa', /La aprobación de un asesor no implica que Oqupa haya verificado su identidad/],
    ['the content licence never covers personal data', /Esta licencia no incluye tus datos personales/],
    ['no valuation or professional advice', /no constituye una tasación|constituye una tasación ni una opinión profesional/],
    ['fraud and gross fault are carved out of the cap', /responsabilidad por dolo o culpa inexcusable/],
  ])('%s', (_label, pattern) => {
    expect(text()).toMatch(pattern)
  })
})

describe('TermsPage — facts stay true', () => {
  // ADR-080 (2026-12-11) changed the window from 48 to 24 hours; refunds still
  // come from the payment history (ADR-049).
  it('publishing is free (ADR-052) and refunds are 24 hours from the payment history (ADR-049, ADR-080)', () => {
    const t = text()
    expect(t).toMatch(/Publicar y buscar anuncios en Oqupa es gratuito/)
    expect(t).toMatch(/dentro de las primeras 24 horas desde que empieza, desde tu historial de pagos/)
  })

  it('keeps Peruvian consumers’ mandatory rights wherever liability is limited', () => {
    const t = text()
    expect(t).toMatch(/derechos irrenunciables que te reconoce la legislación peruana de protección al consumidor/)
    expect(t).toMatch(/sin perjuicio de las normas imperativas del Perú/)
  })

  it('never says listings expire (ADR-014)', () => {
    expect(text()).not.toMatch(/venc(e|en|imiento)|expira/i)
  })
})
