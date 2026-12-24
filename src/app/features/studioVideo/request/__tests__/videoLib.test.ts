import { describe, expect, it } from 'vitest'
import { improveNote, lineProblem, pollUntil, priceSplit, splitPhotos, usableCount } from '../videoLib'
import type { VideoRequest } from '../../studioVideoApi'

const base: VideoRequest = {
  requestId: 'r', projectId: 'p', listingId: 'L', state: 'ready',
  options: { profilePhoto: false, agencyLogo: false, aiLabelWholeVideo: false, voiceOver: false, showPhone: false },
  userLine: '', notifyBy: ['app', 'email'], photoCount: 5, photoKeys: ['k0', 'k1', 'k2', 'k3', 'k4'], aiPhotos: { count: 2, credits: 4 },
  analysis: {
    outcome: 'weak', usable: 3, correctable: 2, weakPhotos: [], choices: ['upload', 'improve_ai', 'continue'],
    photos: [
      { photoIndex: 0, verdict: 'anchor', problems: [] }, { photoIndex: 1, verdict: 'support', problems: [] }, { photoIndex: 2, verdict: 'support', problems: [] },
      { photoIndex: 3, verdict: 'correct', problems: ['too_dark'] }, { photoIndex: 4, verdict: 'omit', problems: ['wrong_kind'] },
    ],
  },
  choice: null, quoteId: null, refusal: null, revisionsLeft: 2,
}

describe('her own line', () => {
  it('passes plain words and refuses a phone, a link, an e-mail, markup or 101 letters', () => {
    expect(lineProblem('')).toBeNull()
    expect(lineProblem('Destaca la piscina y la terraza.')).toBeNull()
    for (const bad of ['llámame al 987 654 321', 'mira www.x.com', 'ana@example.com', '<b>hola</b>', 'visita x.pe']) expect(lineProblem(bad)).toBe('bad')
    expect(lineProblem('a'.repeat(101))).toBe('long')
  })
})

describe('the photos', () => {
  it('splits weak (with the drawn reason) from good, and knows which is left out', () => {
    const s = splitPhotos(base)
    expect(s.good.map((c) => c.index)).toEqual([0, 1, 2])
    expect(s.weak.map((c) => [c.index, c.reason, c.key])).toEqual([[3, 'Oscura', 'k3'], [4, 'No muestra la propiedad', 'k4']])
    expect(s.omitted.map((c) => c.index)).toEqual([4])
  })
  it('a photo left out only for repeating another is shown nowhere', () => {
    const r = { ...base, analysis: { ...base.analysis!, photos: [{ photoIndex: 0, verdict: 'omit' as const, problems: ['duplicate'] }] } }
    const s = splitPhotos(r)
    expect([s.weak.length, s.good.length]).toEqual([0, 0])
  })
  it('names what the improvement is about, in the singular or plural', () => {
    expect(improveNote(base)).toBe('La oscura.')
    const two = { ...base, analysis: { ...base.analysis!, photos: [
      { photoIndex: 0, verdict: 'correct' as const, problems: ['too_dark'] }, { photoIndex: 1, verdict: 'correct' as const, problems: ['too_dark'] }, { photoIndex: 2, verdict: 'correct' as const, problems: ['blurry'] },
    ] } }
    expect(improveNote(two)).toBe('Las oscuras y la borrosa.')
  })
  it('counts usable photos including correctable ones', () => { expect(usableCount(base)).toBe(5) })
})

describe('the price', () => {
  it('splits the AI photos out only when she chose them', () => {
    expect(priceSplit(34, base)).toEqual({ video: 34, ai: 0, photos: 0 })
    expect(priceSplit(34, { ...base, choice: 'improve_ai' })).toEqual({ video: 30, ai: 4, photos: 2 })
  })
})

describe('pollUntil', () => {
  it('stops when done, on timeout, and at once when stopped', async () => {
    let n = 0
    const wait = async () => {}
    expect(await pollUntil(async () => (n += 1) >= 3, { isStopped: () => false, wait })).toBe('done')
    expect(await pollUntil(async () => false, { isStopped: () => false, wait, ms: 1000, limitMs: 3000 })).toBe('timeout')
    expect(await pollUntil(async () => false, { isStopped: () => true, wait })).toBe('stopped')
  })
})
