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
  fileNameFor,
  copyText,
  SHARE_KIT_MESSAGES,
  type ShareKit,
} from '../shareKit'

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

  it('when the fetch fails, opens the file in a new tab instead of failing silently', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
    const open = vi.fn()
    vi.stubGlobal('open', open)
    const result = await downloadFile('https://images-staging.oqupa.com/k.jpg', 'a.jpg')
    expect(result).toBe('opened')
    expect(open).toHaveBeenCalledWith('https://images-staging.oqupa.com/k.jpg', '_blank', 'noopener')
  })

  it('a non-200 answer also falls back to opening the file', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 403 }))
    const open = vi.fn()
    vi.stubGlobal('open', open)
    expect(await downloadFile('https://x/k.pdf', 'a.pdf')).toBe('opened')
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
