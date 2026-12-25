// @vitest-environment jsdom
// F-11 (2026-12-12): the legal pages cover the owner/agent tools and keep the
// clauses that make the protective wording enforceable in Peru. Record:
// Oqupa-Platform docs/legal/2026-12-12-privacy-and-terms.md.
import type { ComponentType } from 'react'
import { describe, it, expect, vi } from 'vitest'
import { render } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

vi.mock('@/hooks/useDocumentMeta', () => ({ useDocumentMeta: () => {} }))
import TermsPage from '../TermsPage'
import PrivacyPage from '../PrivacyPage'

function textOf(Page: ComponentType) {
  const { container } = render(<MemoryRouter><Page /></MemoryRouter>)
  return { container, text: container.textContent!.replace(/\s+/g, ' ') }
}

describe('Privacidad — F-11', () => {
  it('carries Google’s Limited Use statement word for word (Google Calendar)', () => {
    const { text } = textOf(PrivacyPage)
    expect(text).toContain(
      "Oqupa's use and transfer to any other app of information received from Google APIs will adhere to the Google API Services User Data Policy, including the Limited Use requirements.",
    )
    expect(text).toMatch(/no la usamos para entrenar modelos de inteligencia artificial/)
  })

  it('says what Oqupa keeps of a removed listing, and that nothing personal is kept (ADR-081)', () => {
    const { text } = textOf(PrivacyPage)
    expect(text).toMatch(/Papelera durante 30 días/)
    expect(text).toMatch(/Lo que Oqupa conserva de la propiedad/)
    expect(text).toMatch(/No conservamos tu nombre, teléfono, correo ni cuenta/)
  })

  it('owner reports: no account needed, opens counted per device per day, the sender never learns who', () => {
    const { text } = textOf(PrivacyPage)
    expect(text).toMatch(/una apertura por dispositivo y por día/)
    expect(text).toMatch(/sin decir quién lo abrió/)
  })

  it('interested buyers: recorded without name, phone or email; known only if the buyer gives them', () => {
    const { text } = textOf(PrivacyPage)
    expect(text).toMatch(/que hubo un interesado, cuándo y cómo llegó, sin tu nombre, teléfono ni correo/)
    expect(text).toMatch(/Solo conocerá tu nombre y tu número si se los das tú/)
  })

  it('lists every Ley 29733 right, including impedir el suministro and tutela', () => {
    const { text } = textOf(PrivacyPage)
    for (const r of ['Actualización e inclusión:', 'Impedir el suministro:', 'Tutela e indemnización:', 'Portabilidad:']) {
      expect(text).toContain(r)
    }
  })

  it('the iPhone app sends nothing to Meta (analytics_logger.dart shouldSendToMeta)', () => {
    expect(textOf(PrivacyPage).text).toMatch(/La app para iPhone no envía nada a Meta/)
  })

  it('names the mail sender and the PUBLICIDAD label', () => {
    const { text } = textOf(PrivacyPage)
    expect(text).toMatch(/Resend/)
    expect(text).toMatch(/"PUBLICIDAD"/)
  })

  it('every section has an anchor the contents list links to', () => {
    const { container } = textOf(PrivacyPage)
    for (const a of container.querySelectorAll('nav a')) {
      const id = a.getAttribute('href')!.slice(1)
      expect(container.querySelector(`#${id}`)).not.toBeNull()
    }
  })
})

describe('Términos — F-11', () => {
  it('consumers keep INDECOPI and Peruvian courts; no forced arbitration', () => {
    const { text } = textOf(TermsPage)
    expect(text).toMatch(/puedes acudir al INDECOPI y a los jueces del Perú/)
    expect(text).toMatch(/ni a someterte a arbitraje/)
  })

  it('a complaints channel with a written answer within 15 business days', () => {
    expect(textOf(TermsPage).text).toMatch(/por escrito en un plazo máximo de 15 días hábiles/)
  })

  it('whoever answers a listing is responsible for the buyers’ data they receive', () => {
    expect(textOf(TermsPage).text).toMatch(/eres responsable de ese uso conforme a la Ley N° 29733/)
  })

  it('the licence over the kept house data is permanent, expressly accepted, and never with personal data', () => {
    const { text } = textOf(TermsPage)
    expect(text).toMatch(/con una excepción que aceptas expresamente/)
    expect(text).toMatch(/nunca junto con tu nombre, teléfono, correo o cuenta/)
  })

  it('measures on an account are explained and can be reviewed by a person', () => {
    const { text } = textOf(TermsPage)
    expect(text).toMatch(/te avisaremos antes con el motivo/)
    expect(text).toMatch(/una persona revisará la decisión/)
  })

  it('the US$ 100 cap does not limit Oqupa’s own liability to Peruvian consumers', () => {
    expect(textOf(TermsPage).text).toMatch(/Si eres consumidor en el Perú, esta sección no limita la responsabilidad de Oqupa por sus propios hechos/)
  })

  it('a removed boosted listing loses its destacado even if restored (ADR-080)', () => {
    expect(textOf(TermsPage).text).toMatch(/no vuelve aunque la restaures desde la Papelera/)
  })

  it('advertising by call, SMS or WhatsApp only with express consent', () => {
    expect(textOf(TermsPage).text).toMatch(/por llamada, SMS o WhatsApp solo si lo aceptaste expresamente/)
  })

  it('every section has an anchor the contents list links to', () => {
    const { container } = textOf(TermsPage)
    const links = container.querySelectorAll('nav a')
    expect(links.length).toBe(container.querySelectorAll('h2').length)
    for (const a of links) {
      expect(container.querySelector(a.getAttribute('href')!)).not.toBeNull()
    }
  })
})

// STU-SHAPE-WEB — decision of 2026-12-25 (ADR-121, app repo): Estudio never adds an AI label by itself; the person decides.
describe('Términos — Estudio IA video (2026-12-25)', () => {
  it('says the video is her Contenido and that she decides the label, under «4. Tu contenido»', () => {
    const { text } = textOf(TermsPage)
    const at = text.indexOf('4. Tu contenido')
    const para = 'Si usas Estudio IA para crear un video con tus fotos, ese video es parte de tu Contenido. Tú decides si lleva la etiqueta «Hecho con IA» y eres responsable de lo que publicas.'
    expect(text.indexOf(para)).toBeGreaterThan(at)
    expect(text.indexOf(para)).toBeLessThan(text.indexOf('5. Normas de uso'))
  })
})
