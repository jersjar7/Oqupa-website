// @vitest-environment jsdom
// STU-UX-NAV — one skeleton per Estudio page, in that page's own shape, used by every waiting stage (the app shell while the session
// is read, the switches, the page's code, the page's data), so nothing jumps between them (measured on staging: layout shift < 0.1).
import { describe, expect, it, afterEach } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { estudioSkeletonFor } from '../skeletons'

afterEach(cleanup)
const show = (path: string) => { const s = estudioSkeletonFor(path); return s ? render(s) : null }

describe('the skeleton for each Estudio address', () => {
  it('Crear: the switch, TU SALDO, the title and the ask card', () => {
    show('/app/estudio')
    const sk = screen.getByTestId('crear-skeleton')
    expect(sk.querySelector('[data-sk="tabs"]')).toBeTruthy()
    expect(sk.querySelector('[data-sk="saldo"]')).toBeTruthy()
    expect(sk.querySelector('[data-sk="ask"]')).toBeTruthy()
  })
  it('Revisamos tus fotos: a card with a grid of photo boxes and the button', () => {
    show('/app/estudio/video/vr_1')
    const sk = screen.getByTestId('fotos-skeleton')
    expect(sk.querySelectorAll('[data-sk="photo"]').length).toBeGreaterThanOrEqual(5)
    expect(sk.querySelector('[data-sk="button"]')).toBeTruthy()
  })
  it('Revisa tu video: the two cards (choices and price), side by side on a computer', () => {
    show('/app/estudio/video/vr_1/opciones')
    const sk = screen.getByTestId('opciones-skeleton')
    expect(sk.querySelector('[data-sk="options"]')).toBeTruthy()
    expect(sk.querySelector('[data-sk="price"]')).toBeTruthy()
    expect(sk.querySelector('.lg\\:grid-cols-\\[minmax\\(0\\,1fr\\)_340px\\]')).toBeTruthy()
  })
  it('Creando tu video: the five steps', () => {
    show('/app/estudio/creando/p1/job_1')
    expect(screen.getByTestId('progreso-skeleton').querySelectorAll('[data-sk="step"]').length).toBe(5)
  })
  it('Mis proyectos and a project', () => {
    show('/app/estudio/proyectos')
    expect(screen.getByTestId('proyectos-skeleton')).toBeTruthy()
    cleanup()
    show('/app/estudio/proyectos/p1')
    expect(screen.getByTestId('video-skeleton').querySelector('[data-sk="video"]')).toBeTruthy()
  })
  it('anywhere else: none (the shell keeps its plain waiting)', () => {
    expect(estudioSkeletonFor('/app/listings')).toBeNull()
    expect(estudioSkeletonFor('/app/estudio/comprar')).toBeNull()
  })
})
