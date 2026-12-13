// @vitest-environment jsdom
// DISC-16 (2026-12-12): the legal pages move to the concept layout — plain
// sections, anchors, a collapsed "En esta página" jump list — and THE WORDS DO
// NOT CHANGE. The fixture is the visible text of both pages as it stood on
// development at 44cafbd (after F-11), before any layout work. This test
// extracts the same text from today's pages and proves it is identical word for
// word: the legal body, and the labels of the section index.
//
// A deliberate wording change (F-11b, a lawyer's edit) regenerates the fixture
// in the same commit:  WRITE_LEGAL_BASELINE=1 npx vitest run LegalPages.sameText
import type { ComponentType } from 'react'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it, expect, vi, afterEach } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

vi.mock('@/hooks/useDocumentMeta', () => ({ useDocumentMeta: () => {} }))
import TermsPage from '../TermsPage'
import PrivacyPage from '../PrivacyPage'

afterEach(cleanup)

const FIXTURE = join(__dirname, '__fixtures__', 'legal-text-baseline.json')

const BLOCK = new Set([
  'ADDRESS', 'ARTICLE', 'ASIDE', 'BLOCKQUOTE', 'BR', 'BUTTON', 'DD', 'DETAILS', 'DIV', 'DL', 'DT',
  'FOOTER', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'HEADER', 'HR', 'LI', 'MAIN', 'NAV', 'OL', 'P',
  'SECTION', 'SUMMARY', 'TABLE', 'TBODY', 'TD', 'TH', 'THEAD', 'TR', 'UL',
])

const words = (s: string) => s.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean)

/**
 * The words a reader sees. `index` is the section index (every <nav>, by its
 * link labels, in order); `body` is everything else, without the index and the
 * control that opens it ([data-legal-index], whose words the layout test pins). Block elements are
 * separated by a space so "Título" + "Párrafo" never read as one word; inline
 * elements (links, bold) are joined as the reader sees them.
 */
export function legalText(container: HTMLElement) {
  const clone = container.cloneNode(true) as HTMLElement
  const index: string[] = []
  clone.querySelectorAll('nav').forEach((nav) => {
    nav.querySelectorAll('a').forEach((a) => index.push(words(a.textContent ?? '').join(' ')))
    nav.remove()
  })
  clone.querySelectorAll('[data-legal-index]').forEach((el) => el.remove())
  // Decorative pieces (icons) carry aria-hidden and no words.
  clone.querySelectorAll('[aria-hidden="true"]').forEach((el) => el.remove())
  clone.querySelectorAll('*').forEach((el) => {
    if (BLOCK.has(el.tagName)) {
      el.before(' ')
      el.after(' ')
    }
  })
  return { body: words(clone.textContent ?? ''), index }
}

function textOf(Page: ComponentType) {
  const { container } = render(<MemoryRouter><Page /></MemoryRouter>)
  return legalText(container)
}

const PAGES: Array<['terms' | 'privacy', ComponentType]> = [
  ['terms', TermsPage],
  ['privacy', PrivacyPage],
]

if (process.env.WRITE_LEGAL_BASELINE) {
  it('writes the baseline', () => {
    const out: Record<string, { body: string; index: string[] }> = {}
    for (const [name, Page] of PAGES) {
      const t = textOf(Page)
      out[name] = { body: t.body.join(' '), index: t.index }
      cleanup()
    }
    writeFileSync(FIXTURE, JSON.stringify(out, null, 2) + '\n')
  })
} else {
  const baseline = JSON.parse(readFileSync(FIXTURE, 'utf8')) as Record<
    string,
    { body: string; index: string[] }
  >

  describe('DISC-16 — the legal text is unchanged word for word', () => {
    it.each(PAGES)('%s: the legal body is the same words, in the same order', (name, Page) => {
      const { body } = textOf(Page)
      const before = baseline[name]!.body.split(' ')
      // Report the first difference, not two thousand-word strings.
      const n = Math.max(before.length, body.length)
      let at = -1
      for (let i = 0; i < n; i++) if (before[i] !== body[i]) { at = i; break }
      const near = (ws: string[]) => ws.slice(Math.max(0, at - 8), at + 8).join(' ')
      expect(at, `first difference at word ${at}:\n before: …${near(before)}…\n after:  …${near(body)}…`).toBe(-1)
      expect(body).toEqual(before)
    })

    it.each(PAGES)('%s: the section index lists the same sections', (name, Page) => {
      expect(textOf(Page).index).toEqual(baseline[name]!.index)
    })
  })
}
