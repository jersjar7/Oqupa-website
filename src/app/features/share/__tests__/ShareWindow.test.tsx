// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within, act } from '@testing-library/react'

/**
 * IA-02 — the COMPARTIR window from Mis propiedades ⋯ (board w15 w-share-*).
 * Six destinations, each saying what really happens; an editable message with
 * Copiar texto; Imágenes para redes with Descargar; Ficha en PDF with
 * Descargar / Imprimir. The kit comes from getShareKit (mocked here).
 */

// jsdom has no <dialog>.showModal: a shell that keeps the title and close button.
vi.mock('@/app/components/ui/Modal', () => ({
  default: ({ isOpen, onClose, title, children }: { isOpen: boolean; onClose: () => void; title?: string; children: React.ReactNode }) =>
    isOpen ? (
      <div role="dialog" aria-label={title}>
        <h2>{title}</h2>
        <button onClick={onClose}>Cerrar</button>
        {children}
      </div>
    ) : null,
}))

const fetchShareKit = vi.fn()
const downloadFile = vi.fn()
const printPdf = vi.fn()
const copyText = vi.fn()
const fetchFile = vi.fn()
const shareImageFile = vi.fn()
vi.mock('../shareKit', async (importActual) => {
  const actual = await importActual<typeof import('../shareKit')>()
  return {
    ...actual,
    fetchShareKit: (id: string) => fetchShareKit(id),
    downloadFile: (url: string, name: string) => downloadFile(url, name),
    printPdf: (url: string) => printPdf(url),
    copyText: (t: string) => copyText(t),
    fetchFile: (url: string, name: string) => fetchFile(url, name),
    shareImageFile: (f: File) => shareImageFile(f),
  }
})
vi.mock('@/lib/analytics', () => ({ AnalyticsLogger: { shareListing: vi.fn() } }))

import ShareWindow from '../ShareWindow'
import type { ShareKit } from '../shareKit'
import type { Listing } from '@/types/listing'
import type { Property } from '@/types/property'

const SITE = 'https://oqupa-staging.web.app/property/L1?utm_source=share&utm_medium='
const link = (d: string, m = 'web') => `${SITE}${m}&utm_content=${d}`
const IMG = 'https://images-staging.oqupa.com/share-kit/P1/L1/abcdef012345'
const head = 'Casa en venta en Castilla · US$ 96,000\n3 hab. · 2 baños · 160 m²\nMírala en Oqupa: '

const KIT: ShareKit = {
  listingId: 'L1',
  version: 'v1',
  cached: true,
  renderedAt: null,
  destinations: {
    whatsapp: { text: head + link('whatsapp'), link: link('whatsapp') },
    facebook: { text: head + link('facebook'), link: link('facebook') },
    messenger: { text: head + link('messenger'), link: link('messenger') },
    copy: { text: head + link('copy'), link: link('copy') },
    whatsapp_estado: { text: null, link: link('whatsapp_estado', 'qr'), image: `${IMG}-estado.jpg` },
    instagram_story: { text: null, link: link('instagram_story', 'qr'), image: `${IMG}-story.jpg` },
  },
  images: {
    story: { url: `${IMG}-story.jpg`, link: link('instagram_story', 'qr') },
    estado: { url: `${IMG}-estado.jpg`, link: link('whatsapp_estado', 'qr') },
    post: { url: `${IMG}-post.jpg`, link: link('post', 'qr') },
    square: { url: `${IMG}-square.jpg`, link: link('square', 'qr') },
  },
  ficha: { url: `${IMG}-ficha.pdf`, link: link('ficha_qr', 'qr') },
}

const listing = {
  id: 'L1', propertyId: 'P1', status: 'active', price: { amount: 96000, currency: 'USD' },
  media: { photoKeys: ['property-photos/P1/1-0.webp'] },
} as unknown as Listing
const property = {
  operationType: 'venta', propertyType: 'casa', location: { distrito: 'Castilla' },
  specs: { bedroomCount: 3, bathroomCount: 2, totalAreaInSquareMeters: 160 },
} as unknown as Property

let open: ReturnType<typeof vi.fn>

beforeEach(() => {
  fetchShareKit.mockReset().mockResolvedValue(KIT)
  downloadFile.mockReset().mockResolvedValue('downloaded')
  printPdf.mockReset().mockReturnValue('opened')
  copyText.mockReset().mockResolvedValue(true)
  fetchFile.mockReset().mockImplementation((_u: string, name: string) => Promise.resolve(new File(['x'], name, { type: 'image/jpeg' })))
  shareImageFile.mockReset().mockResolvedValue('shared')
  // A tab object: the tab opened (null would be a blocked tab).
  open = vi.fn(() => ({}))
  vi.stubGlobal('open', open)
})
afterEach(() => {
  vi.unstubAllGlobals()
  delete (navigator as unknown as Record<string, unknown>).userAgent
  delete (navigator as unknown as Record<string, unknown>).maxTouchPoints
})

const IPHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1'
const ANDROID_UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36'
function asPhone(ua: string, touchPoints = 5) {
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('coarse'), addEventListener() {}, removeEventListener() {} }))
  Object.defineProperty(navigator, 'userAgent', { configurable: true, get: () => ua })
  Object.defineProperty(navigator, 'maxTouchPoints', { configurable: true, get: () => touchPoints })
}

async function setup(onClose = vi.fn()) {
  render(<ShareWindow isOpen onClose={onClose} listing={listing} property={property} />)
  await screen.findByRole('textbox', { name: 'Mensaje' })
  return { onClose }
}
const row = (name: RegExp) => screen.getByRole('button', { name })

describe('the Compartir window', () => {
  it('asks getShareKit for this listing and names it', async () => {
    await setup()
    expect(fetchShareKit).toHaveBeenCalledWith('L1')
    expect(screen.getByRole('heading', { name: 'Compartir' })).toBeTruthy()
    expect(screen.getAllByText('Casa en Castilla').length).toBeGreaterThan(0)
    expect(screen.getByText('US$ 96,000 · Castilla')).toBeTruthy()
  })

  it('the message is the server’s text and can be changed', async () => {
    await setup()
    const box = screen.getByRole('textbox', { name: 'Mensaje' }) as HTMLTextAreaElement
    expect(box.value).toBe(KIT.destinations.copy.text)
    expect(screen.getByText('Puedes cambiar el texto')).toBeTruthy()
    fireEvent.change(box, { target: { value: 'Hola' } })
    expect(box.value).toBe('Hola')
  })

  it('six destinations, in the board’s order, each saying what really happens', async () => {
    await setup()
    const expected: [string, string][] = [
      ['WhatsApp', 'Con tu mensaje y el enlace'],
      ['Estado de WhatsApp', 'Guarda la imagen y súbela desde tu celular'],
      ['Instagram historia', 'Guarda la imagen y súbela desde tu celular'],
      ['Facebook', 'Copia el texto y abre Facebook'],
      ['Copiar texto', 'Mensaje y enlace'],
      ['Ficha en PDF', 'Para imprimir o enviar'],
      ['Imágenes para redes', 'Historia, publicación y cuadrada'],
    ]
    const rows = within(screen.getByTestId('share-destinations')).getAllByRole('button')
    expect(rows.map((r) => r.textContent)).toEqual(expected.map(([t, s]) => t + s))
  })

  it('Copiar texto copies what is in the box and says Texto copiado', async () => {
    await setup()
    fireEvent.change(screen.getByRole('textbox', { name: 'Mensaje' }), { target: { value: `Hola ${link('copy')}` } })
    await act(async () => { fireEvent.click(row(/^Copiar texto/)) })
    expect(copyText).toHaveBeenCalledWith(`Hola ${link('copy')}`)
    expect(await screen.findByText('Texto copiado')).toBeTruthy()
  })

  it('a refused clipboard says so in Spanish', async () => {
    copyText.mockResolvedValue(false)
    await setup()
    await act(async () => { fireEvent.click(row(/^Copiar texto/)) })
    expect(await screen.findByText('No se pudo copiar el texto.')).toBeTruthy()
  })
})

describe('WhatsApp', () => {
  it('shows the preview and opens wa.me with the edited text, its own link and no number', async () => {
    await setup()
    fireEvent.change(screen.getByRole('textbox', { name: 'Mensaje' }), { target: { value: `Mira esto ${link('copy')}` } })
    fireEvent.click(row(/^WhatsApp/))
    expect(screen.getByRole('heading', { name: 'Enviar por WhatsApp' })).toBeTruthy()
    expect(screen.getByText('Así se verá. La tarjeta la arma WhatsApp con el enlace.')).toBeTruthy()
    expect(screen.getByText('Se abre WhatsApp con el mensaje listo. Tú eliges a quién se lo mandas.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Abrir WhatsApp/i }))
    expect(open).toHaveBeenCalledTimes(1)
    const url = new URL(String(open.mock.calls[0]?.[0]))
    expect(url.origin + url.pathname).toBe('https://wa.me/')
    expect(url.searchParams.get('text')).toBe(`Mira esto ${link('whatsapp')}`)
    expect(url.searchParams.has('phone')).toBe(false)
  })

  it('← Compartir goes back with the edited text kept', async () => {
    await setup()
    fireEvent.change(screen.getByRole('textbox', { name: 'Mensaje' }), { target: { value: 'Mío' } })
    fireEvent.click(row(/^WhatsApp/))
    fireEvent.click(screen.getByRole('button', { name: 'Compartir' }))
    expect((screen.getByRole('textbox', { name: 'Mensaje' }) as HTMLTextAreaElement).value).toBe('Mío')
  })
})

describe('Estado de WhatsApp and Instagram historia — saved, then uploaded from the phone', () => {
  it('Estado: the 9:16 estado image, three steps, Guardar imagen downloads it', async () => {
    await setup()
    fireEvent.click(row(/^Estado de WhatsApp/))
    expect(screen.getByRole('heading', { name: 'Estado de WhatsApp' })).toBeTruthy()
    for (const t of ['Guarda la imagen', 'Súbela desde tu celular', 'En WhatsApp, Estado']) expect(screen.getByText(t)).toBeTruthy()
    expect((screen.getByRole('img', { name: /Imagen para Estado de WhatsApp/ }) as HTMLImageElement).src).toBe(KIT.images.estado.url)
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /Guardar imagen/i })) })
    expect(downloadFile).toHaveBeenCalledWith(KIT.images.estado.url, 'oqupa-estado-L1.jpg')
  })

  it('Instagram: the story image, Guardar imagen downloads it', async () => {
    await setup()
    fireEvent.click(row(/^Instagram historia/))
    expect(screen.getByText('En Instagram, Historia')).toBeTruthy()
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /Guardar imagen/i })) })
    expect(downloadFile).toHaveBeenCalledWith(KIT.images.story.url, 'oqupa-historia-L1.jpg')
  })
})

describe('Facebook — three steps', () => {
  it('Copiar texto, then Abrir Facebook opens its window with the link; the text is on the clipboard to paste', async () => {
    await setup()
    fireEvent.click(row(/^Facebook/))
    expect(screen.getByRole('heading', { name: 'Compartir en Facebook' })).toBeTruthy()
    for (const t of ['Copia el texto', 'Abre Facebook', 'Pega el texto']) expect(screen.getByText(t)).toBeTruthy()
    expect(screen.getByText('Facebook solo recibe el enlace, no el texto')).toBeTruthy()

    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /^Copiar texto$/i })) })
    expect(copyText).toHaveBeenLastCalledWith(head + link('facebook'))
    expect(await screen.findByText('Texto copiado')).toBeTruthy()

    copyText.mockClear()
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /Abrir Facebook/i })) })
    // Copied again on the way out, so the paste never finds an empty clipboard.
    expect(copyText).toHaveBeenCalledWith(head + link('facebook'))
    expect(open).toHaveBeenCalledWith(
      `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(link('facebook'))}`,
      '_blank',
    )
  })
})

describe('a blocked WhatsApp or Facebook tab says so, and a retry works', () => {
  it('WhatsApp', async () => {
    open.mockReturnValue(null)
    await setup()
    fireEvent.click(row(/^WhatsApp/))
    fireEvent.click(screen.getByRole('button', { name: /Abrir WhatsApp/i }))
    expect(await screen.findByText('No se pudo abrir WhatsApp. Inténtalo de nuevo.')).toBeTruthy()
    open.mockReturnValue({})
    fireEvent.click(screen.getByRole('button', { name: /Abrir WhatsApp/i }))
    expect(open).toHaveBeenCalledTimes(2)
  })

  it('Facebook', async () => {
    open.mockReturnValue(null)
    await setup()
    fireEvent.click(row(/^Facebook/))
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /Abrir Facebook/i })) })
    expect(await screen.findByText('No se pudo abrir Facebook. Inténtalo de nuevo.')).toBeTruthy()
    open.mockReturnValue({})
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /Abrir Facebook/i })) })
    expect(open).toHaveBeenCalledTimes(2)
  })
})

describe('Imágenes para redes', () => {
  it('Historia, Publicación and Cuadrada, each with Descargar', async () => {
    await setup()
    fireEvent.click(row(/^Imágenes para redes/))
    expect(screen.getByRole('heading', { name: 'Imágenes para redes' })).toBeTruthy()
    expect(screen.getByText('Hechas con tus fotos y los datos de la propiedad.')).toBeTruthy()
    for (const t of ['Historia', 'Publicación', 'Cuadrada', 'Estado e historia · 9:16', 'Feed · 4:5', 'Mensajes · 1:1']) {
      expect(screen.getByText(t)).toBeTruthy()
    }
    const buttons = screen.getAllByRole('button', { name: /Descargar/i })
    expect(buttons).toHaveLength(3)
    for (const b of buttons) await act(async () => { fireEvent.click(b) })
    expect(downloadFile.mock.calls).toEqual([
      [KIT.images.story.url, 'oqupa-historia-L1.jpg'],
      [KIT.images.post.url, 'oqupa-publicacion-L1.jpg'],
      [KIT.images.square.url, 'oqupa-cuadrada-L1.jpg'],
    ])
  })
})

describe('Ficha en PDF', () => {
  it('Descargar PDF saves the ficha; Imprimir prints it', async () => {
    await setup()
    fireEvent.click(row(/^Ficha en PDF/))
    expect(screen.getByRole('heading', { name: 'Ficha en PDF' })).toBeTruthy()
    expect(screen.getByText('Una hoja con la foto, los datos y un código QR que lleva a la propiedad en Oqupa.')).toBeTruthy()
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /Descargar PDF/i })) })
    expect(downloadFile).toHaveBeenCalledWith(KIT.ficha.url, 'oqupa-ficha-L1.pdf')
    // Opened inside the click, before anything is awaited.
    fireEvent.click(screen.getByRole('button', { name: /Imprimir/i }))
    expect(printPdf).toHaveBeenCalledWith(KIT.ficha.url)
    expect(screen.getByRole('button', { name: /Imprimir/i }).getAttribute('aria-busy')).not.toBe('true')
  })

  it('a blocked tab says so in Spanish', async () => {
    printPdf.mockReturnValue('blocked')
    await setup()
    fireEvent.click(row(/^Ficha en PDF/))
    fireEvent.click(screen.getByRole('button', { name: /Imprimir/i }))
    expect(await screen.findByText('No se pudo abrir la ficha. Inténtalo de nuevo.')).toBeTruthy()
  })
})

describe('round 2', () => {
  it('after a blocked Imprimir tab, the next tap tries again at once', async () => {
    printPdf.mockReturnValueOnce('blocked').mockReturnValueOnce('opened')
    await setup()
    fireEvent.click(row(/^Ficha en PDF/))
    fireEvent.click(screen.getByRole('button', { name: /Imprimir/i }))
    fireEvent.click(screen.getByRole('button', { name: /Imprimir/i }))
    expect(printPdf).toHaveBeenCalledTimes(2)
  })

  it('a failed download’s toast is dropped if the person has left that page', async () => {
    let finish!: (r: string) => void
    downloadFile.mockImplementation(() => new Promise((r) => { finish = r }))
    await setup()
    fireEvent.click(row(/^Ficha en PDF/))
    fireEvent.click(screen.getByRole('button', { name: /Descargar PDF/i }))
    fireEvent.click(screen.getByRole('button', { name: 'Compartir' }))
    await act(async () => { finish('failed') })
    expect(screen.queryByText('No se pudo descargar. Inténtalo de nuevo.')).toBeNull()
  })
})

describe('a download that did not save says so', () => {
  for (const result of ['opened', 'failed']) {
    it(`${result}: "No se pudo descargar. Inténtalo de nuevo."`, async () => {
      downloadFile.mockResolvedValue(result)
      await setup()
      fireEvent.click(row(/^Ficha en PDF/))
      await act(async () => { fireEvent.click(screen.getByRole('button', { name: /Descargar PDF/i })) })
      expect(await screen.findByText('No se pudo descargar. Inténtalo de nuevo.')).toBeTruthy()
    })
  }

  it('a saved file says nothing', async () => {
    await setup()
    fireEvent.click(row(/^Ficha en PDF/))
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /Descargar PDF/i })) })
    expect(screen.queryByTestId('toast')).toBeNull()
  })

  it('two downloads at once both run (busy is per button)', async () => {
    let finish!: () => void
    downloadFile.mockImplementation(() => new Promise((r) => { finish = () => r('downloaded') }))
    await setup()
    fireEvent.click(row(/^Imágenes para redes/))
    const [a, b] = screen.getAllByRole('button', { name: /Descargar/i })
    fireEvent.click(a!)
    fireEvent.click(b!)
    fireEvent.click(a!)
    expect(downloadFile).toHaveBeenCalledTimes(2)
    await act(async () => { finish() })
  })
})

describe('on an Android phone: the image downloads (it lands in the Galería)', () => {
  beforeEach(() => asPhone(ANDROID_UA))

  it('Estado: "Descarga la imagen / Queda en tu galería", then the phone steps; never "pásala a tu celular"', async () => {
    await setup()
    fireEvent.click(row(/^Estado de WhatsApp/))
    for (const t of ['Descarga la imagen', 'Queda en tu galería', 'Abre WhatsApp', 'Y entra a Estado', 'Elige la imagen', 'Y publícala']) {
      expect(screen.getByText(t)).toBeTruthy()
    }
    expect(screen.queryByText('Elige «Guardar imagen»')).toBeNull()
    expect(screen.queryByText(/Pásala a tu celular/)).toBeNull()
  })

  it('Instagram: the Android steps', async () => {
    await setup()
    fireEvent.click(row(/^Instagram historia/))
    for (const t of ['Descarga la imagen', 'Queda en tu galería', 'Abre Instagram', 'Y crea una historia', 'Elige la imagen', 'Y publícala']) {
      expect(screen.getByText(t)).toBeTruthy()
    }
    expect(screen.queryByText(/Pásala a tu celular/)).toBeNull()
  })

  it('Guardar imagen downloads at once; no share sheet, no fetch for one', async () => {
    await setup()
    fireEvent.click(row(/^Estado de WhatsApp/))
    const b = screen.getByRole('button', { name: /Guardar imagen/i }) as HTMLButtonElement
    expect(b.getAttribute('aria-busy')).toBeNull()
    await act(async () => { fireEvent.click(b) })
    expect(downloadFile).toHaveBeenCalledWith(KIT.images.estado.url, 'oqupa-estado-L1.jpg')
    expect(shareImageFile).not.toHaveBeenCalled()
    expect(fetchFile).not.toHaveBeenCalled()
  })
})

describe('an iPad that says it is a Mac (touch points > 1) is treated as iOS', () => {
  it('uses the share sheet', async () => {
    asPhone('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15', 5)
    await setup()
    fireEvent.click(row(/^Estado de WhatsApp/))
    expect(screen.getByText('Elige «Guardar imagen»')).toBeTruthy()
    const b = screen.getByRole('button', { name: /Guardar imagen/i }) as HTMLButtonElement
    await waitFor(() => expect(b.getAttribute('aria-busy')).toBeNull())
    await act(async () => { fireEvent.click(b) })
    await waitFor(() => expect(shareImageFile).toHaveBeenCalledTimes(1))
    expect(downloadFile).not.toHaveBeenCalled()
  })
})

describe('on an iPhone (share sheet → Fotos)', () => {
  beforeEach(() => asPhone(IPHONE_UA))

  it('a tap before the image is ready does nothing; the button waits, then shares', async () => {
    let resolveFile!: (f: File) => void
    fetchFile.mockImplementation(() => new Promise<File>((r) => { resolveFile = r }))
    await setup()
    fireEvent.click(row(/^Estado de WhatsApp/))
    const b = screen.getByRole('button', { name: /Guardar imagen/i }) as HTMLButtonElement
    expect(b.getAttribute('aria-busy')).toBe('true')
    fireEvent.click(b)
    expect(shareImageFile).not.toHaveBeenCalled()
    expect(downloadFile).not.toHaveBeenCalled()
    await act(async () => { resolveFile(new File(['x'], 'oqupa-estado-L1.jpg', { type: 'image/jpeg' })) })
    await waitFor(() => expect(b.getAttribute('aria-busy')).toBeNull())
    await act(async () => { fireEvent.click(b) })
    await waitFor(() => expect(shareImageFile).toHaveBeenCalledTimes(1))
    expect(downloadFile).not.toHaveBeenCalled()
  })

  it('Estado: the phone steps, never "pásala a tu celular"', async () => {
    await setup()
    fireEvent.click(row(/^Estado de WhatsApp/))
    for (const t of ['Guarda la imagen', 'Elige «Guardar imagen»', 'Abre WhatsApp', 'Y entra a Estado', 'Elige la imagen', 'Y publícala']) {
      expect(screen.getByText(t)).toBeTruthy()
    }
    expect(screen.queryByText(/Pásala a tu celular/)).toBeNull()
    expect(screen.queryByText('Súbela desde tu celular')).toBeNull()
  })

  it('Instagram: the phone steps', async () => {
    await setup()
    fireEvent.click(row(/^Instagram historia/))
    for (const t of ['Guarda la imagen', 'Elige «Guardar imagen»', 'Abre Instagram', 'Y crea una historia', 'Elige la imagen', 'Y publícala']) {
      expect(screen.getByText(t)).toBeTruthy()
    }
    expect(screen.queryByText(/Pásala a tu celular/)).toBeNull()
  })

  it('Guardar imagen opens the share sheet with the file (so it can go to Fotos), no download', async () => {
    await setup()
    fireEvent.click(row(/^Estado de WhatsApp/))
    expect(fetchFile).toHaveBeenCalledWith(KIT.images.estado.url, 'oqupa-estado-L1.jpg')
    await tapWhenReady()
    await waitFor(() => expect(shareImageFile).toHaveBeenCalledTimes(1))
    expect((shareImageFile.mock.calls[0]?.[0] as File).name).toBe('oqupa-estado-L1.jpg')
    expect(downloadFile).not.toHaveBeenCalled()
  })

  it('closing the sheet does nothing more', async () => {
    shareImageFile.mockResolvedValue('cancelled')
    await setup()
    fireEvent.click(row(/^Instagram historia/))
    await tapWhenReady()
    await waitFor(() => expect(shareImageFile).toHaveBeenCalledTimes(1))
    expect(downloadFile).not.toHaveBeenCalled()
    expect(screen.queryByTestId('toast')).toBeNull()
  })

  it('no share sheet: the image downloads instead', async () => {
    shareImageFile.mockResolvedValue('unavailable')
    await setup()
    fireEvent.click(row(/^Estado de WhatsApp/))
    await tapWhenReady()
    await waitFor(() => expect(shareImageFile).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(downloadFile).toHaveBeenCalledWith(KIT.images.estado.url, 'oqupa-estado-L1.jpg'))
  })

  it('the image not fetchable: the button stops waiting and downloads', async () => {
    fetchFile.mockRejectedValue(new Error('cors'))
    await setup()
    fireEvent.click(row(/^Estado de WhatsApp/))
    await tapWhenReady()
    expect(shareImageFile).not.toHaveBeenCalled()
    await waitFor(() => expect(downloadFile).toHaveBeenCalledWith(KIT.images.estado.url, 'oqupa-estado-L1.jpg'))
  })
})

/** Waits until Guardar imagen stops waiting for its image, then taps it. */
async function tapWhenReady() {
  const b = screen.getByRole('button', { name: /Guardar imagen/i }) as HTMLButtonElement
  await waitFor(() => expect(b.getAttribute('aria-busy')).toBeNull())
  await act(async () => { fireEvent.click(b) })
}

describe('on a computer', () => {
  it('Estado keeps the board’s computer steps and never fetches for a share sheet', async () => {
    await setup()
    fireEvent.click(row(/^Estado de WhatsApp/))
    for (const t of ['Súbela desde tu celular', 'Pásala a tu celular y ábrela desde ahí']) expect(screen.getByText(t)).toBeTruthy()
    expect(fetchFile).not.toHaveBeenCalled()
  })
})

describe('double clicks', () => {
  it('Abrir WhatsApp opens one tab', async () => {
    await setup()
    fireEvent.click(row(/^WhatsApp/))
    const b = screen.getByRole('button', { name: /Abrir WhatsApp/i })
    fireEvent.click(b)
    fireEvent.click(b)
    expect(open).toHaveBeenCalledTimes(1)
  })

  it('Abrir Facebook opens one tab', async () => {
    await setup()
    fireEvent.click(row(/^Facebook/))
    const b = screen.getByRole('button', { name: /Abrir Facebook/i })
    fireEvent.click(b)
    fireEvent.click(b)
    expect(open).toHaveBeenCalledTimes(1)
  })

  it('Copiar texto copies once while the first copy is under way', async () => {
    let done!: (v: boolean) => void
    copyText.mockImplementation(() => new Promise((r) => { done = r }))
    await setup()
    fireEvent.click(row(/^Copiar texto/))
    fireEvent.click(row(/^Copiar texto/))
    expect(copyText).toHaveBeenCalledTimes(1)
    await act(async () => { done(true) })
  })
})

describe('WhatsApp preview card', () => {
  it('its title is built like the real link card: type, operation, price, distrito', async () => {
    await setup()
    fireEvent.click(row(/^WhatsApp/))
    expect(screen.getByText('Casa en venta · US$ 96,000 · Castilla')).toBeTruthy()
  })
})

describe('focus and toast on each page change', () => {
  it('a page’s heading takes focus; back on Compartir, the row you came from does', async () => {
    await setup()
    fireEvent.click(row(/^Facebook/))
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Compartir en Facebook' }))
    fireEvent.click(screen.getByRole('button', { name: 'Compartir' }))
    expect(document.activeElement).toBe(row(/^Facebook/))
  })

  it('the toast does not follow you to the next page', async () => {
    await setup()
    await act(async () => { fireEvent.click(row(/^Copiar texto/)) })
    expect(await screen.findByText('Texto copiado')).toBeTruthy()
    fireEvent.click(row(/^WhatsApp/))
    expect(screen.queryByText('Texto copiado')).toBeNull()
  })

  it('the listing’s name shows once on the Compartir page', async () => {
    await setup()
    expect(screen.getAllByText('Casa en Castilla')).toHaveLength(1)
  })
})

describe('waiting and refusals', () => {
  it('says it is preparing while the kit is drawn', async () => {
    let resolve!: (k: ShareKit) => void
    fetchShareKit.mockReturnValue(new Promise<ShareKit>((r) => { resolve = r }))
    render(<ShareWindow isOpen onClose={vi.fn()} listing={listing} property={property} />)
    expect(screen.getByText('Preparando tu mensaje y tus imágenes…')).toBeTruthy()
    await act(async () => { resolve(KIT) })
    expect(screen.queryByText('Preparando tu mensaje y tus imágenes…')).toBeNull()
  })

  it('shows the server’s Spanish refusal, and Reintentar asks again', async () => {
    fetchShareKit.mockRejectedValueOnce({ code: 'functions/resource-exhausted', message: 'Ya preparamos tus imágenes hace un momento. Inténtalo en un minuto.' })
    render(<ShareWindow isOpen onClose={vi.fn()} listing={listing} property={property} />)
    expect(await screen.findByText('Ya preparamos tus imágenes hace un momento. Inténtalo en un minuto.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Reintentar/i }))
    await screen.findByRole('textbox', { name: 'Mensaje' })
    expect(fetchShareKit).toHaveBeenCalledTimes(2)
  })

  it('a raw English error never reaches the screen', async () => {
    fetchShareKit.mockRejectedValueOnce({ code: 'functions/internal', message: 'internal' })
    render(<ShareWindow isOpen onClose={vi.fn()} listing={listing} property={property} />)
    expect(await screen.findByText('No pudimos preparar las imágenes. Inténtalo de nuevo.')).toBeTruthy()
    expect(screen.queryByText('internal')).toBeNull()
  })

  it('closed: nothing is asked of the server', () => {
    render(<ShareWindow isOpen={false} onClose={vi.fn()} listing={listing} property={property} />)
    expect(fetchShareKit).not.toHaveBeenCalled()
  })

  it('reopening starts on the Compartir page again', async () => {
    const { rerender } = render(<ShareWindow isOpen onClose={vi.fn()} listing={listing} property={property} />)
    await screen.findByRole('textbox', { name: 'Mensaje' })
    fireEvent.click(row(/^Ficha en PDF/))
    rerender(<ShareWindow isOpen={false} onClose={vi.fn()} listing={listing} property={property} />)
    rerender(<ShareWindow isOpen onClose={vi.fn()} listing={listing} property={property} />)
    await waitFor(() => expect(screen.getByTestId('share-destinations')).toBeTruthy())
  })
})
