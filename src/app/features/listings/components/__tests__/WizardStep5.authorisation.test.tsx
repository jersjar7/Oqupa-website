// @vitest-environment jsdom
// LST-04 — the owner's written authorisation on the Precio step, personal
// publish (the website has no company publish yet). Contract:
// switch off = today exactly; the box only for realtor/relative on a new
// listing; PUBLICAR grey with "Marca la casilla para publicar" until
// ticked; the copy uploaded before publishing (a failed upload publishes
// nothing); declareListingAuthorisation after the listing is written.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

const h = vi.hoisted(() => ({
  switchOn: false,
  order: [] as string[],
  uploadError: null as unknown,
  uploads: [] as Array<{ uid: string; file: File }>,
  declares: [] as Array<{ uid: string; listingId: string; fileKey?: string }>,
  declareResult: 'declared' as 'declared' | 'failed' | 'bad-file' | 'refused',
  publishes: 0,
}))

vi.mock('@/lib/firebase', () => ({ db: {}, functions: {}, storage: {}, auth: { currentUser: { uid: 'u1' } } }))
vi.mock('@/lib/analytics', () => ({ AnalyticsLogger: new Proxy({}, { get: () => () => {} }) }))
vi.mock('@/components/ShareFormatModal', () => ({ default: () => null }))
vi.mock('sonner', () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }))
vi.mock('@/lib/capabilitySwitches', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/capabilitySwitches')>()),
  useCapabilitySwitch: (name: string) => name === 'listingAuthorisation' && h.switchOn,
}))
vi.mock('../../authorisation/authorisationService', () => ({
  uploadAuthorisation: async ({ uid, file }: { uid: string; file: File }) => {
    h.order.push('upload')
    if (h.uploadError) throw h.uploadError
    h.uploads.push({ uid, file })
    return `listingAuthorisations/personal/${uid}/1-${file.name}`
  },
  declareAuthorisationAfterPublish: async (req: { uid: string; listingId: string; fileKey?: string }) => {
    h.order.push('declare')
    h.declares.push(req)
    return h.declareResult
  },
}))
vi.mock('../../authorisation/useRetryPendingDeclarations', () => ({ useRetryPendingDeclarations: () => {} }))
vi.mock('@/services/publishService', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/services/publishService')>()),
  publishListing: async () => {
    h.order.push('publish')
    h.publishes += 1
    return { listingId: 'L1', propertyId: 'P1', alreadyPublished: false, contentChanged: false }
  },
}))

import WizardStep5 from '../WizardStep5'
import { useListingFormStore } from '@/stores/listingFormStore'
import { useAuthStore } from '@/stores/authStore'

const HINT = 'Marca la casilla para publicar'
const TICK = 'Declaro que tengo la autorización escrita del dueño para publicar esta propiedad'

const renderStep = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <WizardStep5 />
      </MemoryRouter>
    </QueryClientProvider>,
  )
const publish = () => screen.getByRole('button', { name: /publicar|reintentar/i }) as HTMLButtonElement
const tick = () => screen.getByRole('checkbox', { name: TICK })
const pdf = (name = 'carta.pdf', size = 100) => {
  const f = new File(['x'], name, { type: 'application/pdf' })
  Object.defineProperty(f, 'size', { value: size })
  return f
}
const attach = (file: File) => fireEvent.change(screen.getByTestId('authorisation-file'), { target: { files: [file] } })

function draft(role: 'owner' | 'realtor' | 'relative') {
  useListingFormStore.getState().reset()
  useListingFormStore.getState().updateData({
    propertyType: 'terreno', operationType: 'venta', role,
    description: 'Terreno amplio con todos los servicios cerca de la avenida',
    totalAreaInSquareMeters: 200, latitude: -5.19, longitude: -80.63,
    calle: 'Av. Grau 123', distrito: 'Piura', provincia: 'Piura', departamento: 'Piura',
    amount: 50000, currency: 'USD',
    photos: [new File(['i'], 'f.jpg', { type: 'image/jpeg' })],
  })
  useListingFormStore.getState().setStep(5)
}

beforeEach(() => {
  window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false })) as unknown as typeof window.matchMedia
  Element.prototype.scrollIntoView = vi.fn()
  localStorage.clear()
  sessionStorage.clear()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  Object.assign(h, { switchOn: true, uploadError: null, declareResult: 'declared', publishes: 0 })
  h.order.length = 0
  h.uploads.length = 0
  h.declares.length = 0
  useAuthStore.setState({
    user: {
      id: 'u1', email: 'a@x.pe', name: 'Ana', createdAt: new Date('2025-01-01'),
      updatedAt: new Date(), isActive: true, isPhoneVerified: true, isIdentityVerified: false,
      isVerifiedRealtor: false, claimsThisMonth: 0, claimMonth: '2026-12',
      contactInfo: { phoneNumber: '+51999999999' },
    },
  } as never)
})

describe('LST-04 — who sees the box', () => {
  it('switch off: no box, no hint, PUBLICAR as today, nothing declared', async () => {
    h.switchOn = false
    draft('realtor')
    renderStep()
    expect(screen.queryByRole('checkbox', { name: TICK })).toBeNull()
    expect(screen.queryByText(HINT)).toBeNull()
    expect(publish().disabled).toBe(false)
    fireEvent.click(publish())
    await waitFor(() => expect(h.publishes).toBe(1))
    await new Promise((r) => setTimeout(r, 20))
    expect(h.order).toEqual(['publish'])
  })

  it('the owner never sees it', () => {
    draft('owner')
    renderStep()
    expect(screen.queryByRole('checkbox', { name: TICK })).toBeNull()
    expect(publish().disabled).toBe(false)
  })

  it.each(['realtor', 'relative'] as const)('%s: the box with the concept\'s words', (role) => {
    draft(role)
    renderStep()
    expect(tick().getAttribute('aria-checked')).toBe('false')
    expect(screen.getByText('Oqupa no la revisa ni la publica. La muestras si el dueño u Oqupa la piden.')).toBeTruthy()
    expect(screen.getByRole('button', { name: /Adjuntarla \(opcional\)/ })).toBeTruthy()
    expect(screen.queryByText(/Pedir la autorización/)).toBeNull()
  })

  it('editing a listing: never', () => {
    draft('realtor')
    useListingFormStore.setState({ isEditMode: true, editListingId: 'L9', editPropertyId: 'P9' })
    renderStep()
    expect(screen.queryByRole('checkbox', { name: TICK })).toBeNull()
    useListingFormStore.setState({ isEditMode: false, editListingId: null, editPropertyId: null })
  })
})

describe('LST-04 — PUBLICAR waits for the tick', () => {
  it('grey with the hint until ticked; unticking greys it again', () => {
    draft('realtor')
    renderStep()
    const hint = () => screen.getByText(HINT)
    expect(publish().disabled).toBe(true)
    // Above the buttons, centred (as the app shows it).
    expect(hint().compareDocumentPosition(publish()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(hint().className).toMatch(/\btext-center\b/)
    expect(hint().className).not.toMatch(/\binvisible\b/)
    expect(hint().className).toMatch(/\btext-ink\b/)
    expect(publish().getAttribute('aria-describedby')).toBe('authorisation-hint')
    // The main button, not ready yet: a muted fill, not an outline.
    expect(publish().className).toMatch(/\bbg-ink\/10\b/)
    expect(publish().className).toMatch(/\bborder-transparent\b/)
    fireEvent.click(tick())
    expect(publish().disabled).toBe(false)
    // Kept in place (so the buttons do not jump), hidden from sight and from screen readers.
    expect(hint().className).toMatch(/\binvisible\b/)
    expect(hint().getAttribute('aria-hidden')).toBe('true')
    expect(publish().getAttribute('aria-describedby')).toBeNull()
    fireEvent.click(tick())
    expect(publish().disabled).toBe(true)
    expect(hint().className).not.toMatch(/\binvisible\b/)
  })

  it('Enter in the price box does not publish while unticked', async () => {
    draft('realtor')
    const { container } = renderStep()
    fireEvent.submit(container.querySelector('form')!)
    await new Promise((r) => setTimeout(r, 20))
    expect(h.publishes).toBe(0)
  })
})

describe('LST-04 — the copy', () => {
  it('Adjuntarla and Quitar are 44 px tap targets', () => {
    draft('realtor')
    renderStep()
    expect(screen.getByRole('button', { name: /Adjuntarla/ }).className).toMatch(/min-h-\[44px\]/)
    attach(pdf())
    expect(screen.getByRole('button', { name: /Quitar/ }).className).toMatch(/min-h-\[44px\]/)
  })

  it('a PDF is shown by name with Quitar; unticking keeps it', () => {
    draft('realtor')
    renderStep()
    fireEvent.click(tick())
    attach(pdf('autorizacion.pdf'))
    expect(screen.getByText('autorizacion.pdf')).toBeTruthy()
    fireEvent.click(tick())
    expect(screen.getByText('autorizacion.pdf')).toBeTruthy()
    expect(publish().disabled).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: /Quitar/ }))
    expect(screen.queryByText('autorizacion.pdf')).toBeNull()
  })

  it('too big or the wrong kind: "Adjunta un PDF o una foto de hasta 10 MB."', () => {
    draft('realtor')
    renderStep()
    attach(pdf('grande.pdf', 10 * 1024 * 1024 + 1))
    expect(screen.getByRole('alert').textContent).toBe('Adjunta un PDF o una foto de hasta 10 MB.')
    expect(screen.queryByText('grande.pdf')).toBeNull()
    attach(new File(['<svg/>'], 'x.svg', { type: 'image/svg+xml' }))
    expect(screen.queryByText('x.svg')).toBeNull()
    attach(pdf('ok.pdf'))
    expect(screen.queryByText('Adjunta un PDF o una foto de hasta 10 MB.')).toBeNull()
    expect(screen.getByText('ok.pdf')).toBeTruthy()
  })
})

describe('LST-04 — publishing', () => {
  it('ticked, no copy: publish, then declare {listingId}', async () => {
    draft('relative')
    renderStep()
    fireEvent.click(tick())
    fireEvent.click(publish())
    await waitFor(() => expect(h.declares).toHaveLength(1))
    expect(h.order).toEqual(['publish', 'declare'])
    expect(h.declares[0]).toEqual({ uid: 'u1', listingId: 'L1' })
  })

  it('with a copy: upload first, then publish, then declare {listingId, fileKey}', async () => {
    draft('realtor')
    renderStep()
    fireEvent.click(tick())
    const file = pdf('carta.pdf')
    attach(file)
    fireEvent.click(publish())
    await waitFor(() => expect(h.declares).toHaveLength(1))
    expect(h.order).toEqual(['upload', 'publish', 'declare'])
    expect(h.uploads).toEqual([{ uid: 'u1', file }])
    expect(h.declares[0]).toEqual({ uid: 'u1', listingId: 'L1', fileKey: 'listingAuthorisations/personal/u1/1-carta.pdf' })
  })

  it('a failed upload publishes nothing and says so in Spanish', async () => {
    h.uploadError = new Error('storage/unauthorized')
    draft('realtor')
    renderStep()
    fireEvent.click(tick())
    attach(pdf())
    fireEvent.click(publish())
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('No pudimos adjuntar la autorización. Súbela otra vez.'))
    expect(h.publishes).toBe(0)
    expect(h.declares).toHaveLength(0)
    expect(useListingFormStore.getState().publishedListingId).toBeFalsy()
    // REINTENTAR tries the upload again and then publishes.
    h.uploadError = null
    fireEvent.click(publish())
    await waitFor(() => expect(h.declares).toHaveLength(1))
    expect(h.publishes).toBe(1)
  })

  it('a declaration that failed twice never turns the publish into a failure', async () => {
    h.declareResult = 'failed'
    draft('realtor')
    renderStep()
    fireEvent.click(tick())
    fireEvent.click(publish())
    await waitFor(() => expect(h.declares).toHaveLength(1))
    await waitFor(() => expect(screen.getByRole('button', { name: /publicado/i }).getAttribute('data-status')).toBe('done'))
    expect(useListingFormStore.getState().publishedListingId).toBe('L1')
    expect(screen.queryByRole('alert')).toBeNull()
  })
})
