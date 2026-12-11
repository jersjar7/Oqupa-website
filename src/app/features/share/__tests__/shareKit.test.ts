// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const callable = vi.fn()
const httpsCallable = vi.fn((..._args: unknown[]) => callable)
vi.mock('firebase/functions', () => ({
  getFunctions: (_app: unknown, region: string) => ({ region }),
  httpsCallable: (...args: unknown[]) => httpsCallable(...args),
}))

import {
  fetchShareKit,
  shareKitErrorMessage,
  messageFor,
  whatsAppShareUrl,
  facebookShareUrl,
  downloadFile,
  printPdf,
  shareImageFile,
  fetchFile,
  whatsAppCardTitle,
  fileNameFor,
  copyText,
  isAppleMobile,
  SHARE_KIT_MESSAGES,
  type ShareKit,
} from '../shareKit'

describe('isAppleMobile — only iOS has «Guardar imagen» in its share sheet', () => {
  it.each([
    ['iPhone', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15', 5, true],
    ['iPad (old UA)', 'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15', 5, true],
    ['iPad posing as a Mac', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15', 5, true],
    ['a real Mac', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15', 0, false],
    ['Android', 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/131 Mobile', 5, false],
    ['Windows', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131', 0, false],
  ])('%s', (_name, userAgent, maxTouchPoints, expected) => {
    expect(isAppleMobile({ userAgent, maxTouchPoints })).toBe(expected)
  })
})

const COPY_LINK = 'https://oqupa-staging.web.app/property/L1?utm_source=share&utm_medium=web&utm_content=copy'
const WA_LINK = 'https://oqupa-staging.web.app/property/L1?utm_source=share&utm_medium=web&utm_content=whatsapp'
const FB_LINK = 'https://oqupa-staging.web.app/property/L1?utm_source=share&utm_medium=web&utm_content=facebook'

const KIT = {
  listingId: 'L1',
  destinations: {
    copy: { text: `Casa en venta en Castilla · US$ 96,000\n3 hab. · 2 baños · 160 m²\nMírala en Oqupa: ${COPY_LINK}`, link: COPY_LINK },
    whatsapp: { text: `… ${WA_LINK}`, link: WA_LINK },
    facebook: { text: `… ${FB_LINK}`, link: FB_LINK },
  },
} as unknown as ShareKit

beforeEach(() => {
  callable.mockReset()
  httpsCallable.mockClear()
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('fetchShareKit', () => {
  it('calls getShareKit in southamerica-east1 for the website, with room for a first drawing', async () => {
    callable.mockResolvedValue({ data: KIT })
    const kit = await fetchShareKit('L1')
    expect(kit).toBe(KIT)
    expect(httpsCallable).toHaveBeenCalledWith({ region: 'southamerica-east1' }, 'getShareKit', { timeout: 120_000 })
    expect(callable).toHaveBeenCalledWith({ listingId: 'L1', surface: 'web' })
  })
})

describe('shareKitErrorMessage — the server words, never English', () => {
  it('shows every Spanish message the server sends', () => {
    for (const m of Object.values(SHARE_KIT_MESSAGES)) {
      expect(shareKitErrorMessage({ code: 'functions/failed-precondition', message: m })).toBe(m)
    }
  })

  it('another device drawing this listing’s pictures: the server’s own words, as is', () => {
    const m = 'Estamos preparando otras imágenes de esta propiedad. Inténtalo en un minuto.'
    expect(shareKitErrorMessage({ code: 'functions/resource-exhausted', message: m })).toBe(m)
  })

  it('anything else (internal, a network failure, a raw error) reads as the server failure line', () => {
    const fallback = 'No pudimos preparar las imágenes. Inténtalo de nuevo.'
    expect(shareKitErrorMessage({ code: 'functions/internal', message: 'internal' })).toBe(fallback)
    expect(shareKitErrorMessage(new Error('Failed to fetch'))).toBe(fallback)
    expect(shareKitErrorMessage(undefined)).toBe(fallback)
  })

  it('a timeout or no connection says so in Spanish', () => {
    expect(shareKitErrorMessage({ code: 'functions/deadline-exceeded', message: 'deadline-exceeded' })).toBe(
      'No pudimos preparar las imágenes. Inténtalo de nuevo.',
    )
  })
})

describe('messageFor — the edited message, with each destination’s own link', () => {
  it('unedited: WhatsApp gets the WhatsApp link in place of the copy link', () => {
    expect(messageFor('whatsapp', KIT.destinations.copy.text, KIT)).toBe(
      KIT.destinations.copy.text.replace(COPY_LINK, WA_LINK),
    )
  })

  it('edited: the person’s words stay, only the link changes', () => {
    const edited = `Hola, mira esta casa:\n${COPY_LINK}\nTe va a gustar`
    expect(messageFor('facebook', edited, KIT)).toBe(`Hola, mira esta casa:\n${FB_LINK}\nTe va a gustar`)
  })

  it('Copiar texto keeps exactly what is in the box', () => {
    const edited = `Solo texto ${COPY_LINK}`
    expect(messageFor('copy', edited, KIT)).toBe(edited)
  })

  it('a link the person removed is not put back', () => {
    expect(messageFor('whatsapp', 'Sin enlace', KIT)).toBe('Sin enlace')
  })
})

describe('destination links', () => {
  it('WhatsApp: wa.me with the text and no number', () => {
    const url = whatsAppShareUrl('Casa · US$ 96,000\nMírala')
    expect(url).toBe(`https://wa.me/?text=${encodeURIComponent('Casa · US$ 96,000\nMírala')}`)
    expect(new URL(url).pathname).toBe('/')
  })

  it('Facebook: its share window with the link only', () => {
    expect(facebookShareUrl(FB_LINK)).toBe(`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(FB_LINK)}`)
  })
})

describe('fileNameFor', () => {
  it('names the file by kind and keeps the server’s extension', () => {
    expect(fileNameFor('L1', 'historia', 'https://images-staging.oqupa.com/share-kit/P1/L1/abcdef012345-story.jpg')).toBe(
      'oqupa-historia-L1.jpg',
    )
    expect(fileNameFor('L1', 'ficha', 'https://images-staging.oqupa.com/share-kit/P1/L1/abcdef012345-ficha.pdf')).toBe(
      'oqupa-ficha-L1.pdf',
    )
  })
})

describe('downloadFile — works across origins', () => {
  it('fetches the file as a blob and saves it under its name', async () => {
    const blob = new Blob(['x'], { type: 'image/jpeg' })
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, blob: () => Promise.resolve(blob) })
    vi.stubGlobal('fetch', fetchMock)
    const created: string[] = []
    URL.createObjectURL = vi.fn(() => { created.push('blob:1'); return 'blob:1' })
    URL.revokeObjectURL = vi.fn()
    const clicks: { href: string; download: string }[] = []
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      clicks.push({ href: this.getAttribute('href') ?? '', download: this.download })
    })

    const result = await downloadFile('https://images-staging.oqupa.com/k.jpg', 'oqupa-historia-L1.jpg')

    expect(result).toBe('downloaded')
    expect(fetchMock).toHaveBeenCalledWith('https://images-staging.oqupa.com/k.jpg', { mode: 'cors' })
    expect(clicks).toEqual([{ href: 'blob:1', download: 'oqupa-historia-L1.jpg' }])
  })

  it('when the fetch fails, opens the file in a new tab (cut off from this page) instead of failing silently', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
    const tab = { opener: 'x' as unknown }
    const open = vi.fn(() => tab)
    vi.stubGlobal('open', open)
    const result = await downloadFile('https://images-staging.oqupa.com/k.jpg', 'a.jpg')
    expect(result).toBe('opened')
    expect(open).toHaveBeenCalledWith('https://images-staging.oqupa.com/k.jpg', '_blank')
    expect(tab.opener).toBeNull()
  })

  it('a non-200 answer also falls back to opening the file', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 403 }))
    vi.stubGlobal('open', vi.fn(() => ({ opener: null })))
    expect(await downloadFile('https://x/k.pdf', 'a.pdf')).toBe('opened')
  })

  it('a blocked tab after a failed fetch says failed', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
    vi.stubGlobal('open', vi.fn(() => null))
    expect(await downloadFile('https://x/k.jpg', 'a.jpg')).toBe('failed')
  })
})

describe('printPdf — the browser’s own PDF viewer prints it', () => {
  it('opens the ficha in a new tab at once, inside the click, with no fetch and no frame', () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    const tab = { opener: 'x' as unknown }
    const open = vi.fn(() => tab)
    vi.stubGlobal('open', open)
    expect(printPdf('https://images-staging.oqupa.com/f.pdf')).toBe('opened')
    expect(open).toHaveBeenCalledWith('https://images-staging.oqupa.com/f.pdf', '_blank')
    expect(tab.opener).toBeNull()
    expect(fetchMock).not.toHaveBeenCalled()
    expect(document.querySelector('iframe')).toBeNull()
  })

  it('a blocked tab says blocked', () => {
    vi.stubGlobal('open', vi.fn(() => null))
    expect(printPdf('https://x/f.pdf')).toBe('blocked')
  })
})

describe('shareImageFile — the phone’s share sheet, so the image lands in Fotos', () => {
  const file = new File(['x'], 'oqupa-estado-L1.jpg', { type: 'image/jpeg' })

  it('shares the file when the browser can', async () => {
    const share = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { share, canShare: vi.fn(() => true) })
    expect(await shareImageFile(file)).toBe('shared')
    expect(share).toHaveBeenCalledWith({ files: [file] })
  })

  it('the person closing the sheet is a cancel, not a failure', async () => {
    const abort = Object.assign(new Error('cancel'), { name: 'AbortError' })
    vi.stubGlobal('navigator', { share: vi.fn().mockRejectedValue(abort), canShare: () => true })
    expect(await shareImageFile(file)).toBe('cancelled')
  })

  it('no share, or files not allowed: unavailable (the caller downloads instead)', async () => {
    vi.stubGlobal('navigator', {})
    expect(await shareImageFile(file)).toBe('unavailable')
    vi.stubGlobal('navigator', { share: vi.fn(), canShare: () => false })
    expect(await shareImageFile(file)).toBe('unavailable')
  })

  it('any other refusal is unavailable too', async () => {
    vi.stubGlobal('navigator', { share: vi.fn().mockRejectedValue(new Error('NotAllowedError')), canShare: () => true })
    expect(await shareImageFile(file)).toBe('unavailable')
  })
})

describe('fetchFile', () => {
  it('fetches the image as a named file, ready for the share sheet', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, blob: () => Promise.resolve(new Blob(['x'], { type: 'image/jpeg' })) }))
    const f = await fetchFile('https://x/k.jpg', 'oqupa-estado-L1.jpg')
    expect(f.name).toBe('oqupa-estado-L1.jpg')
    expect(f.type).toBe('image/jpeg')
  })
})

describe('whatsAppCardTitle — the link card’s title, as renderListingMeta writes it', () => {
  const t = (p: Record<string, unknown>) =>
    whatsAppCardTitle({ propertyType: 'casa', operationType: 'venta', distrito: 'Castilla', price: { amount: 700000, currency: 'PEN' }, ...p })
  it('type, operation, price and distrito', () => {
    expect(t({})).toBe('Casa en venta · S/. 700,000 · Castilla')
  })
  it('rentals say al mes / la noche; card type words', () => {
    expect(t({ propertyType: 'departamento', operationType: 'alquiler', price: { amount: 1200, currency: 'PEN' } })).toBe(
      'Departamento en alquiler · S/. 1,200 al mes · Castilla',
    )
    expect(t({ propertyType: 'habitacion', operationType: 'alquiler', rentalDurationType: 'shortTerm', price: { amount: 80, currency: 'USD' } })).toBe(
      'Cuarto en alquiler · US$ 80 la noche · Castilla',
    )
    expect(t({ propertyType: 'local' })).toBe('Local en venta · S/. 700,000 · Castilla')
  })
  it('no price and no distrito are left out', () => {
    expect(t({ price: { amount: 0, currency: 'PEN' }, distrito: '' })).toBe('Casa en venta')
  })
})

describe('copyText', () => {
  it('writes to the clipboard', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { clipboard: { writeText } })
    expect(await copyText('hola')).toBe(true)
    expect(writeText).toHaveBeenCalledWith('hola')
  })

  it('says false when the clipboard refuses and the old way fails too', async () => {
    vi.stubGlobal('navigator', { clipboard: { writeText: vi.fn().mockRejectedValue(new Error('denied')) } })
    document.execCommand = vi.fn(() => false)
    expect(await copyText('hola')).toBe(false)
  })
})
