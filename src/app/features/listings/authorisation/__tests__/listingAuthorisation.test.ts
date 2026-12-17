import { describe, it, expect } from 'vitest'
import {
  LISTING_AUTHORISATION_SWITCH,
  AUTHORISATION_MAX_BYTES,
  AUTHORISATION_WORDS,
  needsAuthorisation,
  authorisationContentType,
  authorisationFileProblem,
  safeAuthorisationName,
  authorisationPath,
} from '../listingAuthorisation'

const file = (name: string, type: string, size = 1000) => ({ name, type, size })

describe('LST-04 — the owner\'s written authorisation (website, personal publish)', () => {
  it('reads the same switch the server reads', () => {
    expect(LISTING_AUTHORISATION_SWITCH).toBe('listingAuthorisation')
  })

  it('uses the concept\'s words exactly', () => {
    expect(AUTHORISATION_WORDS).toEqual({
      tick: 'Declaro que tengo la autorización escrita del dueño para publicar esta propiedad',
      under: 'Oqupa no la revisa ni la publica. La muestras si el dueño u Oqupa la piden.',
      attach: 'Adjuntarla',
      optional: '(opcional)',
      remove: 'Quitar',
      badFile: 'Adjunta un PDF o una foto de hasta 10 MB.',
      hint: 'Marca la casilla para publicar',
      uploadFailed: 'No pudimos adjuntar la autorización. Súbela otra vez.',
    })
  })

  describe('who is asked', () => {
    it('only with the switch on, a new listing, and someone who is not the owner', () => {
      expect(needsAuthorisation({ switchOn: true, isEditMode: false, role: 'realtor' })).toBe(true)
      expect(needsAuthorisation({ switchOn: true, isEditMode: false, role: 'relative' })).toBe(true)
      expect(needsAuthorisation({ switchOn: true, isEditMode: false, role: 'owner' })).toBe(false)
      expect(needsAuthorisation({ switchOn: true, isEditMode: false, role: '' })).toBe(false)
    })
    it('switch off: never (today exactly)', () => {
      expect(needsAuthorisation({ switchOn: false, isEditMode: false, role: 'realtor' })).toBe(false)
    })
    it('editing: never', () => {
      expect(needsAuthorisation({ switchOn: true, isEditMode: true, role: 'realtor' })).toBe(false)
    })
  })

  describe('the file', () => {
    it('a PDF or a photo up to 10 MB is fine', () => {
      for (const [n, t] of [['a.pdf', 'application/pdf'], ['a.jpg', 'image/jpeg'], ['a.png', 'image/png'], ['a.webp', 'image/webp'], ['a.heic', 'image/heic'], ['a.heif', 'image/heif']]) {
        expect(authorisationFileProblem(file(n!, t!))).toBeNull()
      }
      expect(authorisationFileProblem(file('a.pdf', 'application/pdf', AUTHORISATION_MAX_BYTES))).toBeNull()
    })
    it('more than 10 MB, empty, or another kind of file is refused', () => {
      expect(authorisationFileProblem(file('a.pdf', 'application/pdf', AUTHORISATION_MAX_BYTES + 1))).toBe('too-big')
      expect(authorisationFileProblem(file('a.pdf', 'application/pdf', 0))).toBe('empty')
      expect(authorisationFileProblem(file('a.svg', 'image/svg+xml'))).toBe('wrong-type')
      expect(authorisationFileProblem(file('a.html', 'text/html'))).toBe('wrong-type')
      expect(authorisationFileProblem(file('a.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'))).toBe('wrong-type')
      expect(authorisationFileProblem(file('a.gif', 'image/gif'))).toBe('wrong-type')
    })
    it('a browser that gives no type (HEIC on some computers) goes by the extension', () => {
      expect(authorisationContentType(file('Foto.HEIC', ''))).toBe('image/heic')
      expect(authorisationContentType(file('carta.pdf', 'application/octet-stream'))).toBe('application/pdf')
      expect(authorisationContentType(file('carta.jpeg', ''))).toBe('image/jpeg')
      expect(authorisationContentType(file('carta.exe', ''))).toBeNull()
      // Non-standard labels some systems give: read by the extension.
      expect(authorisationContentType(file('carta.pdf', 'application/x-pdf'))).toBe('application/pdf')
      expect(authorisationContentType(file('foto.jpg', 'image/jpg'))).toBe('image/jpeg')
      expect(authorisationFileProblem(file('foto.jpg', 'image/jpg'))).toBeNull()
      expect(authorisationContentType(file('x.svg', 'application/x-pdf'))).toBeNull()
      // A declared type wins over a misleading extension.
      expect(authorisationContentType(file('carta.pdf', 'text/html'))).toBeNull()
    })
  })

  describe('where it is stored', () => {
    it('every character outside A-Z a-z 0-9 . _ - becomes _', () => {
      expect(safeAuthorisationName('Autorización del dueño (firmada).pdf')).toBe('Autorizaci_n_del_due_o__firmada_.pdf')
      expect(safeAuthorisationName('../../x.pdf')).toBe('.._.._x.pdf')
      expect(safeAuthorisationName('')).toBe('archivo')
    })
    it('listingAuthorisations/personal/{uid}/{Date.now()}-{safeName}', () => {
      expect(authorisationPath({ uid: 'u1', name: 'carta firmada.pdf', now: 1797000000000 }))
        .toBe('listingAuthorisations/personal/u1/1797000000000-carta_firmada.pdf')
    })
    it('PUB-21: a member\'s copy goes in her inmobiliaria\'s folder (the server checks the account)', () => {
      expect(authorisationPath({ uid: 'u1', name: 'carta.pdf', now: 5, account: 'norte' }))
        .toBe('listingAuthorisations/norte/u1/5-carta.pdf')
      expect(authorisationPath({ uid: 'u1', name: 'carta.pdf', now: 5, account: 'personal' }))
        .toBe('listingAuthorisations/personal/u1/5-carta.pdf')
    })
    it('PUB-21: an account that is not a plain id is refused, never put in the path', () => {
      for (const account of ['', '../x', 'a/b', 'x'.repeat(129)]) {
        expect(() => authorisationPath({ uid: 'u1', name: 'carta.pdf', now: 5, account })).toThrow()
      }
    })
    it('the file-name segment stays within 140 characters and keeps its extension', () => {
      const path = authorisationPath({ uid: 'u1', name: `${'a'.repeat(300)}.jpeg`, now: 1797000000000 })
      const name = path.split('/').pop()!
      expect(name.length).toBe(140)
      expect(name.startsWith('1797000000000-')).toBe(true)
      expect(name.endsWith('.jpeg')).toBe(true)
      expect(/^[A-Za-z0-9._-]{1,140}$/.test(name)).toBe(true)
    })
    it('a name that is only an extension that is far too long is still cut to 140', () => {
      const name = authorisationPath({ uid: 'u1', name: `x.${'p'.repeat(300)}`, now: 1 }).split('/').pop()!
      expect(name.length).toBeLessThanOrEqual(140)
      expect(name).not.toBe('.')
      expect(name).not.toBe('..')
    })
  })
})
