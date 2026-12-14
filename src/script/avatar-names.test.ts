import { describe, expect, it } from 'vitest'

import { avatarFinds, avatarName, keyOf, lastAvatar, nameIndex, tailKeys } from './avatar-names'
import type { ScriptEvent } from './events'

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

// Scene: a player's avatar is a number, which Showdown's client turns into a trainer's name.
describe('avatarName (#204)', () => {
  it('gives the library name of a number it knows', () => {
    expect(avatarName('266')).toBe('nate')
    expect(avatarName('282')).toBe('wattson')
  })

  // The library gives these back as the number itself or as a custom picture: no name.
  it.each(['295', '0', '007', '1001'])('gives %s back, which has no name', (avatar) => {
    expect(avatarName(avatar)).toBe(avatar)
  })

  it('leaves a word and a custom avatar as they are', () => {
    expect(avatarName('nate')).toBe('nate')
    expect(avatarName('#1')).toBe('#1')
    expect(avatarName('breeder')).toBe('breeder')
    expect(avatarName('')).toBe('')
    expect(avatarName('Zorble_Gen3')).toBe('Zorble_Gen3')
  })

  it('finds a class by the number, in the same call as by the word', () => {
    const find = nameIndex([['nate class', tailKeys(['NATE'])]])
    expect(avatarFinds(find, '266')).toBe('nate class')
    expect(avatarFinds(find, '295')).toBeUndefined()
    expect(avatarFinds(find, '1001')).toBeUndefined()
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

// Scene: Bob's connection drops twice and he joins again; the last line of his names no avatar.
describe('lastAvatar (#161)', () => {
  const player = (line: number, side: 'near' | 'far', avatar?: string): ScriptEvent => ({
    kind: 'player',
    line,
    side,
    name: side,
    ...(avatar === undefined ? {} : { avatar }),
  })
  const events = [
    player(1, 'near', 'quib'),
    player(2, 'far', 'zorble'),
    player(3, 'far', 'blim'),
    player(4, 'far'),
  ]

  it('gives the last player event in which the side names an avatar', () => {
    expect(lastAvatar(events, 'far')).toBe(events[2])
    expect(lastAvatar(events, 'near')).toBe(events[0])
  })

  it('gives none for a side that names none', () => {
    expect(lastAvatar([player(1, 'near', 'quib'), player(2, 'far')], 'far')).toBeUndefined()
  })
})
