// @vitest-environment jsdom
// AS-12 — la asistente's terms and copy page (platform spec 06 §15): shows the
// controller–processor terms the server serves (marked TEXTO LEGAL
// PROVISIONAL, with the sub-processors), records his authorisation with the
// exact version and text hash he was shown, and downloads a copy of all la
// asistente data of his account, every page of it. Only our Spanish lines.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

const call = vi.hoisted(() => vi.fn())
vi.mock('firebase/functions', () => ({
  getFunctions: vi.fn(() => ({})),
  httpsCallable: vi.fn(() => call),
}))
vi.mock('@/app/components/shell/pageMetaContext', () => ({ useSetPageMeta: () => {} }))

import AsistentePrivacyPage, { COPY } from '../AsistentePrivacyPage'
import { downloadCopy, GENERIC_ERROR } from '../privacyService'

const TERMS = {
  version: '2026-12-13-provisional',
  textHash: 'a'.repeat(64),
  provisional: true,
  marker: 'TEXTO LEGAL PROVISIONAL',
  title: 'Términos de encargo de tratamiento de datos personales — la asistente de Oqupa',
  intro: [{ type: 'p', text: 'Este es un texto provisional para pruebas.' }],
  sections: [
    { heading: '1. Quién Es Quién', blocks: [{ type: 'p', text: 'Usted es el responsable.' }] },
    {
      heading: '7. Subencargados',
      blocks: [{ type: 'ul', items: ['Anthropic, PBC — modelo — Estados Unidos', 'OpenAI, L.L.C. — notas de voz — Estados Unidos'] }],
    },
  ],
  subprocessors: [],
}
const answer = (data: unknown) => call.mockResolvedValueOnce({ data })

function renderPage() {
  return render(
    <MemoryRouter>
      <AsistentePrivacyPage />
    </MemoryRouter>,
  )
}

beforeEach(() => {
  call.mockReset()
})

describe('AsistentePrivacyPage', () => {
  it('shows the provisional terms with the sub-processors', async () => {
    answer({ terms: TERMS, acceptance: null })
    renderPage()
    expect(await screen.findByText('TEXTO LEGAL PROVISIONAL')).toBeTruthy()
    expect(screen.getByRole('heading', { name: TERMS.title })).toBeTruthy()
    expect(screen.getByText('Anthropic, PBC — modelo — Estados Unidos')).toBeTruthy()
    expect(screen.getByText('OpenAI, L.L.C. — notas de voz — Estados Unidos')).toBeTruthy()
    expect(call).toHaveBeenCalledWith({ action: 'terms' })
  })

  it('accepting sends the exact version and text hash he was shown, then shows the date', async () => {
    answer({ terms: TERMS, acceptance: null })
    renderPage()
    const button = await screen.findByRole('button', { name: COPY.accept })
    answer({ status: 'accepted', acceptance: { version: TERMS.version, current: true, acceptedAt: '2026-12-13T15:05:00.000Z' } })
    fireEvent.click(button)
    await waitFor(() => expect(call).toHaveBeenLastCalledWith({ action: 'accept', version: TERMS.version, textHash: TERMS.textHash }))
    expect(await screen.findByText(/Aceptaste estos términos el 13 de diciembre de 2026/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: COPY.accept })).toBeNull()
  })

  it('an older acceptance asks him to accept this version', async () => {
    answer({ terms: TERMS, acceptance: { version: 'old', current: false, acceptedAt: '2026-01-01T00:00:00.000Z' } })
    renderPage()
    expect(await screen.findByText(COPY.newVersion)).toBeTruthy()
    expect(screen.getByRole('button', { name: COPY.accept })).toBeTruthy()
  })

  it('a failure shows our own line, never the server text', async () => {
    call.mockRejectedValueOnce(Object.assign(new Error('Internal: stack'), { code: 'functions/internal' }))
    renderPage()
    expect(await screen.findByText(GENERIC_ERROR)).toBeTruthy()
    expect(screen.queryByText(/stack/)).toBeNull()
  })
})

describe('downloadCopy', () => {
  it('fetches every page and joins them into one file', async () => {
    answer({ format: 'oqupa-asistente-copy-v1', uid: 'u1', generatedAt: 'x', documents: [{ path: 'a/1', data: {} }], nextCursor: 'c1' })
    answer({ format: 'oqupa-asistente-copy-v1', uid: 'u1', generatedAt: 'y', documents: [{ path: 'a/2', data: {} }], nextCursor: null })
    const r = await downloadCopy()
    expect(r.ok).toBe(true)
    if (r.ok) {
      expect(r.copy.documents.map((d) => d.path)).toEqual(['a/1', 'a/2'])
      expect(r.copy.format).toBe('oqupa-asistente-copy-v1')
    }
    expect(call).toHaveBeenNthCalledWith(1, { action: 'copy' })
    expect(call).toHaveBeenNthCalledWith(2, { action: 'copy', cursor: 'c1' })
  })

  it('stops on a cursor that does not move (never loops)', async () => {
    for (let i = 0; i < 3; i += 1) answer({ format: 'oqupa-asistente-copy-v1', documents: [], nextCursor: 'same' })
    const r = await downloadCopy()
    expect(r.ok).toBe(false)
    expect(call.mock.calls.length).toBeLessThanOrEqual(3)
  })
})
