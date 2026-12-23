// @vitest-environment jsdom
// DISC-27 — w-x-storereport («¿Qué pasa con esta página?», un toque envía el reporte) and w-x-storereport-sent.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'

const reportPage = vi.hoisted(() => vi.fn(async (_i: unknown) => {}))
vi.mock('@/lib/firebase', () => ({ auth: {}, db: {} }))
vi.mock('../../services/publicPagesService', async (orig) => ({
  ...(await orig<typeof import('../../services/publicPagesService')>()),
  publicPagesService: { reportPage },
}))
const { default: ReportPageButton } = await import('../ReportPageButton')

beforeEach(() => {
  vi.clearAllMocks()
  localStorage.clear()
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) { this.setAttribute('open', '') }
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) { this.removeAttribute('open') }
})

describe('Reportar la página de una inmobiliaria', () => {
  it('names the page under the question and offers the five reasons, a tap sends', async () => {
    render(<ReportPageButton pageKind="inmobiliaria" pageId="inmA" pageName="Sol del Norte" />)
    fireEvent.click(screen.getByRole('button', { name: 'Reportar esta página' }))
    expect(screen.getByText('¿Qué pasa con esta página?')).toBeTruthy()
    expect(screen.getByText('Sol del Norte · un toque envía el reporte')).toBeTruthy()
    for (const r of ['Información falsa', 'Se hace pasar por otra empresa o persona', 'Contenido inapropiado', 'Spam o publicidad', 'Otro']) {
      expect(screen.getByRole('button', { name: r })).toBeTruthy()
    }
    fireEvent.click(screen.getByRole('button', { name: 'Se hace pasar por otra empresa o persona' }))
    await waitFor(() => expect(reportPage).toHaveBeenCalledWith({ pageKind: 'inmobiliaria', pageId: 'inmA', reason: 'Se hace pasar por otra empresa o persona' }))
  })

  it('ends in Reporte enviado with Entendido, and the page then says it was reported', async () => {
    render(<ReportPageButton pageKind="inmobiliaria" pageId="inmA" pageName="Sol del Norte" />)
    fireEvent.click(screen.getByRole('button', { name: 'Reportar esta página' }))
    fireEvent.click(screen.getByRole('button', { name: 'Otro' }))
    expect(await screen.findByText('Reporte enviado')).toBeTruthy()
    expect(screen.getByText('Gracias. El equipo de Oqupa revisará esta página.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Entendido' }))
    expect(await screen.findByText('Ya reportaste esta página. Gracias.')).toBeTruthy()
  })

  it('Cancelar closes without sending', () => {
    render(<ReportPageButton pageKind="asesor" pageId="lucia" pageName="Lucía Paredes" />)
    fireEvent.click(screen.getByRole('button', { name: 'Reportar esta página' }))
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(reportPage).not.toHaveBeenCalled()
  })
})
