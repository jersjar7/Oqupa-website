import { describe, it, expect } from 'vitest'
import { INITIAL_DATA } from '@/stores/listingFormStore'
import type { ListingFormData } from '@/stores/listingFormStore'
import {
  STEP_COUNT, STEP_NAMES, PHOTOS_MESSAGE, dealFields, dealOf, fieldsFor, firstIncompleteStep, hasDraft,
  previewCard, priceLabel, priceText, publishedSentence, stepErrors, typeFields,
  editTitle, editErrors, editSectionOf,
} from '../wizardModel'
import { useListingFormStore } from '@/stores/listingFormStore'
import { issuesThatCount } from '@/app/features/listings/editLimits'

const photo = () => new File(['x'], 'a.jpg', { type: 'image/jpeg' })
const full = (over: Partial<ListingFormData> = {}): ListingFormData => ({
  ...INITIAL_DATA,
  photos: [photo(), photo(), photo()],
  operationType: 'alquiler',
  rentalDurationType: 'longTerm',
  propertyType: 'departamento',
  bedroomCount: 2,
  bathroomCount: 1,
  totalAreaInSquareMeters: 85,
  description: 'Departamento con buena luz, cerca del parque y de la avenida principal.',
  latitude: -5.19,
  longitude: -80.63,
  calle: 'Av. Grau 425',
  distrito: 'Piura',
  provincia: 'Piura',
  departamento: 'Piura',
  amount: 1400,
  currency: 'PEN',
  ...over,
})

describe('the four steps, as the app has them', () => {
  it('Fotos, Detalles, Ubicación, Precio y ayuda', () => {
    expect(STEP_COUNT).toBe(4)
    expect([...STEP_NAMES]).toEqual(['Fotos', 'Detalles', 'Ubicación', 'Precio y ayuda'])
  })
})

describe('stepErrors', () => {
  it('needs 3 photos on Fotos', () => {
    expect(stepErrors(1, { ...INITIAL_DATA, photos: [photo()] }).photos).toBe(PHOTOS_MESSAGE)
    expect(stepErrors(1, full())).toEqual({})
  })
  it('needs the deal and the type on Detalles', () => {
    const e = stepErrors(2, { ...INITIAL_DATA })
    expect(e.operationType).toBeTruthy()
    expect(e.propertyType).toBeTruthy()
    expect(stepErrors(2, full())).toEqual({})
  })
  it('needs the point, the street and the district on Ubicación, in Spanish', () => {
    const e = stepErrors(3, { ...INITIAL_DATA })
    expect(e.latitude).toBe('Busca la dirección o mueve el mapa hasta tu propiedad.')
    expect(e.calle).toBe('Escribe la calle y el número.')
    expect(stepErrors(3, full({ distrito: '' })).distrito).toBe('Elige el distrito.')
    expect(stepErrors(3, full())).toEqual({})
  })
  it('needs a price on Precio y ayuda', () => {
    expect(stepErrors(4, full({ amount: null })).amount).toBeTruthy()
    expect(stepErrors(4, full())).toEqual({})
  })
  it('firstIncompleteStep finds the earliest step missing something', () => {
    expect(firstIncompleteStep(full())).toBeNull()
    expect(firstIncompleteStep(full({ photos: [] }))).toBe(1)
    expect(firstIncompleteStep(full({ calle: '' }))).toBe(3)
    expect(firstIncompleteStep(full({ amount: null }))).toBe(4)
  })
})

describe('deal and type', () => {
  it('Alquilo is a long-term rental; an older short-term draft keeps its choice', () => {
    expect(dealFields('alquiler', { operationType: '', rentalDurationType: '' })).toEqual({ operationType: 'alquiler', rentalDurationType: 'longTerm' })
    expect(dealFields('alquiler', { operationType: 'alquiler', rentalDurationType: 'shortTerm' }).rentalDurationType).toBe('shortTerm')
    expect(dealFields('venta', { operationType: 'alquiler', rentalDurationType: 'longTerm' })).toEqual({ operationType: 'venta', rentalDurationType: '' })
    expect(dealOf({ operationType: '' })).toBeNull()
  })
  it('a terreno has no counters; a cuarto asks for its own bath', () => {
    expect(fieldsFor('terreno')).toEqual({ rooms: false, baths: false, parking: false, privateBath: false })
    expect(fieldsFor('habitacion').privateBath).toBe(true)
    const t = typeFields('terreno', full())
    expect(t.propertyType).toBe('terreno')
    expect(t.bedroomCount).toBeNull()
  })
})

describe('the words', () => {
  it('price label and text follow the deal', () => {
    expect(priceLabel({ operationType: 'alquiler', rentalDurationType: 'longTerm' })).toMatch(/alquiler/i)
    expect(priceText(full())).toBe('S/ 1,400 al mes')
    expect(priceText(full({ operationType: 'venta', rentalDurationType: '', amount: 185000, currency: 'USD' }))).toBe('US$ 185,000')
    expect(priceText(full({ amount: null }))).toBeNull()
  })
  it('the preview card says which step fills each blank', () => {
    const c = previewCard({ ...INITIAL_DATA })
    expect(c.price).toBe('Precio: paso 4')
    expect(c.typeLabel).toBe('Detalles: paso 2')
    expect(c.address).toBe('Ubicación: paso 3')
    const f = previewCard(full())
    expect(f.address).toBe('Av. Grau 425, Piura')
    expect(f.bathrooms).toBe(1)
    expect(previewCard(full({ propertyType: 'terreno' })).bathrooms).toBeUndefined()
    expect(previewCard(full({ showExactLocation: false })).address).toBe('Piura')
  })
  it('Publicada agrees with the type and says the help line only when help was asked', () => {
    expect(publishedSentence('departamento', true)).toBe('Tu departamento ya está en el mapa de Piura. Te avisaremos cuando la gente lo vea y si un asesor quiere ayudarte.')
    expect(publishedSentence('casa', false)).toBe('Tu casa ya está en el mapa de Piura. Te avisaremos cuando la gente la vea.')
  })
  it('hasDraft is false for an untouched start', () => {
    expect(hasDraft({ ...INITIAL_DATA }, 1)).toBe(false)
    expect(hasDraft({ ...INITIAL_DATA }, 2)).toBe(true)
    expect(hasDraft(full(), 1)).toBe(true)
  })
})

describe('Editar (PUB-04b)', () => {
  it('the title names the type and the district', () => {
    expect(editTitle('casa', 'Castilla')).toBe('Editar tu casa en Castilla')
    expect(editTitle('habitacion', '')).toBe('Editar tu cuarto')
    expect(editTitle('', 'Piura')).toBe('Editar tu propiedad en Piura')
  })

  it('a complete listing has nothing to fix', () => {
    expect(editErrors(full(), issuesThatCount)).toEqual({})
  })

  it('checks Detalles, Ubicación and Precio together, each error in its card', () => {
    const e = editErrors(full({ totalAreaInSquareMeters: null, distrito: '', amount: null }), issuesThatCount)
    expect(Object.keys(e).sort()).toEqual(['amount', 'distrito', 'totalAreaInSquareMeters'])
    expect(editSectionOf('amount')).toBe('precio')
    expect(editSectionOf('distrito')).toBe('ubicacion')
    expect(editSectionOf('totalAreaInSquareMeters')).toBe('detalles')
  })

  it('an older listing past a newer limit stays editable while that field is left as loaded', () => {
    const s = useListingFormStore.getState()
    s.reset()
    s.startEdit('L1', 'P1')
    s.updateData(full({ totalAreaInSquareMeters: 2_000_000 }))
    s.markEditBaseline()
    expect(editErrors(useListingFormStore.getState().data, issuesThatCount)).toEqual({})
    // Changed by the owner: the limit applies again.
    s.updateData({ totalAreaInSquareMeters: 3_000_000 })
    expect(editErrors(useListingFormStore.getState().data, issuesThatCount).totalAreaInSquareMeters).toBeTruthy()
    s.reset()
  })
})
