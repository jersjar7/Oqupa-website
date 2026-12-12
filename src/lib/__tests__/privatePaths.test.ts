import { describe, it, expect } from 'vitest'
import { isPrivatePath, redactPrivatePath } from '../privatePaths'

// NEG-05 — an owner report's address is its key (spec 04 §4.1): nothing that
// leaves the browser may carry it.

describe('isPrivatePath', () => {
  it.each([
    ['/informe/abcdefghijklmnopqrstuv', true],
    ['/informe/abcdefghijklmnopqrstuv/', true],
    ['/informe/x', true],
    ['/informe', false],
    ['/informes', false],
    ['/property/abc', false],
    ['/', false],
  ])('%s → %s', (path, expected) => {
    expect(isPrivatePath(path)).toBe(expected)
  })
})

describe('redactPrivatePath', () => {
  it('drops the report id', () => {
    expect(redactPrivatePath('/informe/abcdefghijklmnopqrstuv')).toBe('/informe')
  })
  it('leaves every other path alone', () => {
    expect(redactPrivatePath('/property/abc')).toBe('/property/abc')
    expect(redactPrivatePath('/')).toBe('/')
  })
})
