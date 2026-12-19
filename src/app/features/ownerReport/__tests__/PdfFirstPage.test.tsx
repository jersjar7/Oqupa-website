// @vitest-environment jsdom
// COV-07 — the report's first page while the PDF is prepared (concept G24
// w-an-ownerreport-pdf-loading, L113 m-w-ownerreport-pdf-loading): the grey
// shape of the page and «Preparando tu informe…» with its spinner. Once the
// PDF is here the shape and the words go.
import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'

vi.mock('pdfjs-dist', () => ({ GlobalWorkerOptions: {}, getDocument: () => ({ promise: new Promise(() => {}), destroy: () => {} }) }))
vi.mock('pdfjs-dist/build/pdf.worker.min.mjs?url', () => ({ default: '' }))

import PdfFirstPage from '../PdfFirstPage'

afterEach(cleanup)

describe('PdfFirstPage', () => {
  it('while preparing: the grey shape and «Preparando tu informe…», read out politely', () => {
    render(<PdfFirstPage blob={null} width={300} preparing />)
    const page = screen.getByTestId('report-pdf-page')
    const words = screen.getByText('Preparando tu informe…')
    expect(page.contains(words)).toBe(true)
    expect(words.closest('[role="status"]')).toBeTruthy()
    expect(page.querySelectorAll('[data-skeleton]').length).toBeGreaterThan(0)
  })

  it('not preparing (ready, or it could not be made): no shape and no words', () => {
    render(<PdfFirstPage blob={null} width={300} />)
    expect(screen.queryByText('Preparando tu informe…')).toBeNull()
    expect(screen.getByTestId('report-pdf-page').querySelectorAll('[data-skeleton]').length).toBe(0)
  })
})
