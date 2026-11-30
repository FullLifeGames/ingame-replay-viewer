import { describe, expect, it } from 'vitest'

import { avatarFinds, keyOf, nameIndex, tailKeys } from './avatar-names'

// Invented words only: each backend's spec runs the rule over its own game's names.

describe('keyOf (#143)', () => {
  it('keeps lowercase letters and digits, so two spellings of one name share a key', () => {
    expect(keyOf('Deck_Hand-F')).toBe('deckhandf')
    expect(keyOf('deckhandf')).toBe('deckhandf')
    expect(keyOf('Unit 42')).toBe('unit42')
  })
})

describe('tailKeys (#143)', () => {
  it('gives each tail of the words at twice its start', () => {
    expect(tailKeys(['CAPTAIN', 'ZORBLE'])).toEqual([
      ['captainzorble', 0],
      ['zorble', 2],
    ])
  })

  it('gives a tail of two words or more that ends in M also without it', () => {
    expect(tailKeys(['DECK', 'HAND', 'M'])).toEqual([
      ['deckhandm', 0],
      ['deckhand', 0],
      ['handm', 2],
      ['hand', 2],
      ['m', 4],
    ])
    expect(tailKeys(['M'])).toEqual([['m', 0]])
  })
})

describe('nameIndex (#143)', () => {
  it('lets the lower rank win, whichever value comes first', () => {
    const find = nameIndex([
      ['tail', tailKeys(['X', 'QUIB'])],
      ['whole', tailKeys(['QUIB'])],
    ])
    expect(find('quib')).toBe('whole')
    expect(find('xquib')).toBe('tail')
  })

  it('finds none for a key two values share at one rank, or a key no value has', () => {
    const find = nameIndex([
      ['zap', tailKeys(['ZAP', 'HAND'])],
      ['zip', tailKeys(['ZIP', 'HAND'])],
    ])
    expect(find('hand')).toBeUndefined()
    expect(find('zaphand')).toBe('zap')
    expect(find('ziphand')).toBe('zip')
    expect(find('nowhere')).toBeUndefined()
    const tie = nameIndex([
      ['left', tailKeys(['ZAP'])],
      ['right', tailKeys(['ZAP'])],
    ])
    expect(tie('zap')).toBeUndefined()
  })

  it('finds a value under two names that give one key at one rank', () => {
    const find = nameIndex([
      [7, tailKeys(['BLIM'])],
      [7, tailKeys(['BLIM'])],
    ])
    expect(find('blim')).toBe(7)
  })
})

describe('avatarFinds (#143)', () => {
  const find = nameIndex([
    ['captain', tailKeys(['CAPTAIN', 'ZORBLE'])],
    ['suffixed', [['quibgen9', 0] as const]],
    ['plain', [['quib', 0] as const]],
  ])

  it('finds none for a custom avatar or no avatar at all', () => {
    expect(avatarFinds(find, '#zorble')).toBeUndefined()
    expect(avatarFinds(find, undefined)).toBeUndefined()
    expect(avatarFinds(find, '')).toBeUndefined()
  })

  it('tries the whole avatar, then the part before the first dash', () => {
    expect(avatarFinds(find, 'zorble')).toBe('captain')
    expect(avatarFinds(find, 'Captain-Zorble')).toBe('captain')
    expect(avatarFinds(find, 'zorble-gen9-alt')).toBe('captain')
    expect(avatarFinds(find, 'quib-gen9')).toBe('suffixed')
    expect(avatarFinds(find, 'quib-gen8')).toBe('plain')
    expect(avatarFinds(find, 'nowhere-gen9')).toBeUndefined()
  })
})
