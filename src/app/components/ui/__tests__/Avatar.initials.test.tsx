// @vitest-environment jsdom
// The initials of a photo-less person are the same on the website and the
// app (PRO-02's profilePhotoInitials): the first and the last word.
import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import Avatar from '../Avatar'

const initialsOf = (name: string) => render(<Avatar name={name} />).container.textContent

describe('Avatar initials', () => {
  it('takes the first and the last word, as the app does', () => {
    expect(initialsOf('Claude Dueña QA')).toBe('CQ')
    expect(initialsOf('Claude QA Comprador')).toBe('CC')
    expect(initialsOf('Lucía Paredes')).toBe('LP')
  })
  it('one word gives one letter; none gives the dot', () => {
    expect(initialsOf('  norte  ')).toBe('N')
    expect(initialsOf('   ')).toBe('·')
  })
})
