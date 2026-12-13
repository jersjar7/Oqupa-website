// @vitest-environment jsdom
// DISC-16 (2026-12-12): Términos and Política de privacidad in the concept
// layout (screens w-x-terms, w-x-policy, m-w-terms, m-w-privacy-ios): one
// column, body in the Legal serif at 16 px with 25 px lines, short serif headings, and a collapsed
// "En esta página · N partes" index at the top that jumps to each part. Every
// section and sub-section has its own link anchor. The words are pinned by
// LegalPages.sameText.test.tsx.
import type { ComponentType } from 'react'
import { describe, it, expect, vi, afterEach } from 'vitest'
import { cleanup, fireEvent, render } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'

vi.mock('@/hooks/useDocumentMeta', () => ({ useDocumentMeta: () => {} }))
import TermsPage from '../TermsPage'
import PrivacyPage from '../PrivacyPage'

afterEach(cleanup)

const PAGES: Array<[string, ComponentType, number]> = [
  ['Términos', TermsPage, 26],
  ['Privacidad', PrivacyPage, 18],
]

function Where() {
  const { hash } = useLocation()
  return <output data-testid="hash">{hash}</output>
}

function renderPage(Page: ComponentType) {
  return render(<MemoryRouter><Page /><Where /></MemoryRouter>).container
}

describe('DISC-16 — legal pages in the concept layout', () => {
  it.each(PAGES)('%s: a collapsed "En esta página" index names how many parts', (_n, Page, parts) => {
    const c = renderPage(Page)
    const details = c.querySelector('details')
    expect(details).not.toBeNull()
    expect(details!.open).toBe(false)
    expect(details!.querySelector('summary')!.textContent!.replace(/\s+/g, ' ').trim()).toBe(
      `En esta página · ${parts} partes`,
    )
    expect(details!.querySelectorAll('nav a')).toHaveLength(parts)
  })

  it.each(PAGES)('%s: every index link lands on a section of this page', (_n, Page) => {
    const c = renderPage(Page)
    const links = [...c.querySelectorAll<HTMLAnchorElement>('details nav a')]
    for (const a of links) {
      const id = a.getAttribute('href')!.replace(/^#/, '')
      expect(c.querySelector(`[id="${id}"]`)?.tagName, `#${id}`).toBe('H2')
    }
  })

  it.each(PAGES)('%s: every heading has its own anchor, and no anchor repeats', (_n, Page) => {
    const c = renderPage(Page)
    const headings = [...c.querySelectorAll('h2, h3')]
    expect(headings.length).toBeGreaterThan(0)
    for (const h of headings) expect(h.id, h.textContent!).toMatch(/^[a-z0-9-]+$/)
    const ids = [...c.querySelectorAll('[id]')].map((e) => e.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it.each(PAGES)('%s: choosing a part closes the index and goes to that part', (_n, Page) => {
    const c = renderPage(Page)
    const details = c.querySelector('details')!
    details.open = true
    const link = details.querySelectorAll('nav a')[2]!
    fireEvent.click(link)
    expect(details.open).toBe(false)
    // Through the router, so the page's own hash handling scrolls once the list
    // has closed (a native jump lands short by the height of the open list).
    expect(c.querySelector('[data-testid="hash"]')!.textContent).toBe(link.getAttribute('href'))
  })

  it.each(PAGES)('%s: one readable column — body at 16 px with 25 px lines, in the Legal serif', (_n, Page) => {
    const c = renderPage(Page)
    const body = c.querySelector('[data-legal-body]')
    expect(body).not.toBeNull()
    const cls = body!.className
    expect(cls).toContain('text-base')
    expect(cls).toContain('leading-[25px]')
    // The deck's Legal style (Roboto Serif Light, Jerson 2026-11-28), no longer at 12 px.
    expect(cls).toContain('font-serif')
    expect(cls).toContain('font-light')
    expect(cls).not.toMatch(/\btext-xs\b/)
    // Never bold on serif: emphasis inside the text is Medium.
    expect(cls).toContain('[&_strong]:font-medium')
    // Paragraphs and lists do not override the reading size or line height.
    for (const el of body!.querySelectorAll('p, ul, ol, li')) {
      expect(el.className).not.toMatch(/\btext-(xs|sm)\b|\bleading-(relaxed|tight|snug)\b/)
    }
  })

  it.each(PAGES)('%s: section headings are Roboto Serif Regular, never bold', (_n, Page) => {
    const c = renderPage(Page)
    for (const h of c.querySelectorAll('h1, h2')) {
      expect(h.className).toContain('font-serif')
      expect(h.className).toContain('font-normal')
      expect(h.className).not.toMatch(/font-(bold|semibold|medium)/)
    }
  })
  it.each(PAGES)('%s: index rows are 44 px tap targets, two columns on a computer (review round 1)', (_n, Page) => {
    const c = renderPage(Page)
    const ol = c.querySelector('details nav ol')!
    expect(ol.className).toContain('md:columns-2')
    // 22 px line + 11 px above and below = 44 px.
    expect(ol.className).toContain('leading-[22px]')
    for (const a of ol.querySelectorAll('a')) expect(a.className).toContain('py-[11px]')
    for (const li of ol.querySelectorAll('li')) expect(li.className).toContain('break-inside-avoid')
  })

  it.each(PAGES)('%s: a jump never shows a slice of the part above under the header (review round 1)', (_n, Page) => {
    const c = renderPage(Page)
    // 64 px header + 32 px clear space, less than the 40 px between parts.
    for (const h of c.querySelectorAll('h2')) expect(h.className).toContain('scroll-mt-24')
    // Sub-headings have 24 px above them.
    for (const h of c.querySelectorAll('[data-legal-body] h3')) expect(h.className).toContain('scroll-mt-[88px]')
  })
})
