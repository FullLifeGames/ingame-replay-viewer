import { describe, expect, it } from 'vitest'

import { ENTRY } from './direct-entry.fixtures'
import { classTitle, FALLBACK_CLASS, trainerClassOf, trainerClassValue } from './trainer-class'

// The avatars are Showdown's; the classes are the fixture's, whose numbers are invented.
const CLASSES = ENTRY.trainerClasses

// Scene: the far player's avatar spells one of Black 2's classes, and the opponent takes it.
describe('trainerClassOf (#143)', () => {
  it.each([
    ['wattson-gen3', 'TRAINER_CLASS_WATTSON'],
    ['elesa', 'TRAINER_CLASS_LEADER_ELESA'],
    ['swimmerf', 'TRAINER_CLASS_SWIMMER_F'],
    ['swimmer', 'TRAINER_CLASS_SWIMMER_M'],
    ['pokemonbreeder-gen4', 'TRAINER_CLASS_PKMN_BREEDER_M'],
  ])('gives the class %s spells', (avatar, name) => {
    expect(trainerClassOf(CLASSES, avatar)).toBe(name)
  })

  // Scene (#204): the avatar is the number Showdown's client turns into a name.
  it.each([
    ['282', 'TRAINER_CLASS_WATTSON'],
    ['190', 'TRAINER_CLASS_LEADER_ELESA'],
    ['170', FALLBACK_CLASS],
  ])('gives the class the number %s names', (avatar, name) => {
    expect(trainerClassOf(CLASSES, avatar)).toBe(name)
  })

  // Scene: a trainer with no class of the game, a tie of two classes told apart by a word of
  // digits alone, a number whose name spells none, or no avatar: the Youngster stays.
  it.each(['hilbert', 'clerk', '7', '', undefined])('gives the fallback for %j', (avatar) => {
    expect(trainerClassOf(CLASSES, avatar)).toBe(FALLBACK_CLASS)
  })

  it('gives the fallback for a custom avatar, which is no name', () => {
    expect(trainerClassOf(CLASSES, '#monai')).toBe(FALLBACK_CLASS)
  })

  it('throws by name on a list without the fallback', () => {
    const without = Object.fromEntries(
      Object.entries(CLASSES).filter(([name]) => name !== FALLBACK_CLASS),
    )
    expect(() => trainerClassOf(without, 'wattson')).toThrow(/TRAINER_CLASS_YOUNGSTER/)
  })
})

// Scene: the park writes the class's number, which only the generated list holds.
describe('trainerClassValue (#143)', () => {
  it("gives the fixture's number of a class the list holds", () => {
    expect(trainerClassValue(CLASSES, FALLBACK_CLASS)).toBe(0x21)
  })

  it('throws by name on a class the list lacks', () => {
    expect(() => trainerClassValue(CLASSES, 'TRAINER_CLASS_ZORBLE')).toThrow(
      'the numbers list no trainer class TRAINER_CLASS_ZORBLE',
    )
  })
})

// Scene: a row of the list names the class the far trainer keeps, in a visitor's words.
describe('classTitle (#170)', () => {
  it('gives a class name in words, with no prefix and no word of digits', () => {
    expect(classTitle(FALLBACK_CLASS)).toBe('Youngster')
    expect(classTitle('TRAINER_CLASS_CLERK_M_7')).toBe('Clerk M')
  })

  it('spells PKMN as Pokémon', () => {
    expect(classTitle('TRAINER_CLASS_PKMN_BREEDER_M')).toBe('Pokémon Breeder M')
  })
})
