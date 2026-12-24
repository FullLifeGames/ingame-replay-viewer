import { describe, expect, it } from 'vitest'

import { ENTRY } from './direct-entry.fixtures'
import {
  classTitle,
  FALLBACK_CLASS,
  ownPicturePairs,
  trainerClassOf,
  trainerClassValue,
} from './trainer-class'
import { TRAINER_PICKS, type TrainerPicks } from './trainer-picks'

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
    expect(trainerClassOf(ENTRY, avatar)).toBe(name)
  })

  // Scene (#204): the avatar is the number Showdown's client turns into a name.
  it.each([
    ['282', 'TRAINER_CLASS_WATTSON'],
    ['190', 'TRAINER_CLASS_LEADER_ELESA'],
    ['2', FALLBACK_CLASS],
  ])('gives the class the number %s names', (avatar, name) => {
    expect(trainerClassOf(ENTRY, avatar)).toBe(name)
  })

  // Scene: a trainer with no class of the game, a tie of two classes told apart by a word of
  // digits alone, a number whose name spells none, or no avatar: the Youngster stays.
  it.each(['lucas', 'clerk', '7', '', undefined])('gives the fallback for %j', (avatar) => {
    expect(trainerClassOf(ENTRY, avatar)).toBe(FALLBACK_CLASS)
  })

  it('gives the fallback for a custom avatar, which is no name', () => {
    expect(trainerClassOf(ENTRY, '#monai')).toBe(FALLBACK_CLASS)
  })

  it('throws by name on a list without the fallback', () => {
    const without = Object.fromEntries(
      Object.entries(CLASSES).filter(([name]) => name !== FALLBACK_CLASS),
    )
    expect(() => trainerClassOf({ ...ENTRY, trainerClasses: without }, 'wattson')).toThrow(
      /TRAINER_CLASS_YOUNGSTER/,
    )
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

// Scene: two classes of one rank draw one picture, so either shows what the avatar means (#232).
describe('a tie across one picture (#232)', () => {
  it.each([
    ['kite', 'TRAINER_CLASS_KITE_12'],
    ['quill', 'TRAINER_CLASS_TEAM_ZORBLE_QUILL'],
  ])('gives %s the first of its classes', (avatar, name) => {
    expect(trainerClassOf(ENTRY, avatar)).toBe(name)
  })

  it('gives the fallback for a tie across two pictures', () => {
    expect(trainerClassOf(ENTRY, 'clerk')).toBe(FALLBACK_CLASS)
  })
})

// Scene: an avatar is tied by hand to one of the classes that pokebw2 leaves unnamed.
describe('a tied avatar (#232)', () => {
  const picks: TrainerPicks = {
    zorble: { pair: 2, sex: 'woman' },
    zorbleduel: { pair: 3, sex: 'man' },
    wattson: { pair: 1, sex: 'man' },
  }

  it.each([
    ['zorble', 'TRAINER_CLASS_PKMN_TRAINER_F_904'],
    ['zorble-gen9', 'TRAINER_CLASS_PKMN_TRAINER_F_904'],
    ['zorble-duel', 'TRAINER_CLASS_PKMN_TRAINER_M_905'],
  ])('gives %s the class of its pair and sex', (avatar, name) => {
    expect(trainerClassOf(ENTRY, avatar, picks)).toBe(name)
  })

  it('goes before the class that the avatar spells', () => {
    expect(trainerClassOf(ENTRY, 'wattson', picks)).toBe('TRAINER_CLASS_PKMN_TRAINER_M_901')
  })

  it('leaves the stand-in to an avatar while no tie names it', () => {
    expect(trainerClassOf(ENTRY, 'zorble', {})).toBe(FALLBACK_CLASS)
  })
})

// Scene: the user named the six pictures on 24.12.2026 (#243). The avatars are the pinned
// client's: a number stands for its name, and it draws `-dueldisk` as `-wonderlauncher`.
describe('the ties in the tree (#243)', () => {
  it.each([
    ['M_901', ['nate-wonderlauncher', 'nate-dueldisk']],
    ['F_902', ['rosa-wonderlauncher', 'rosa-dueldisk']],
    ['M_903', ['hilbert', '169']],
    ['F_904', ['hilda', '170']],
    ['M_905', ['hilbert-wonderlauncher', '262', 'hilbert-dueldisk']],
    ['F_906', ['hilda-wonderlauncher', '263', 'hilda-dueldisk']],
  ])('give %s to the avatars %j', (suffix, avatars) => {
    for (const avatar of avatars) {
      expect(trainerClassOf(ENTRY, avatar)).toBe(`TRAINER_CLASS_PKMN_TRAINER_${suffix}`)
    }
  })

  // The plain Nate and Rosa are other pictures, so their names stay with the name rule.
  it('leave the plain Nate and Rosa untied', () => {
    expect(Object.keys(TRAINER_PICKS)).not.toContain('nate')
    expect(Object.keys(TRAINER_PICKS)).not.toContain('rosa')
  })
})

// Scene: the ties name a pair by its place, so the pairs have to be the three the pictures show.
describe('ownPicturePairs (#232)', () => {
  it('pairs the unnamed classes that draw a picture of their own, in class order', () => {
    expect(ownPicturePairs(ENTRY)).toEqual(
      [
        ['M_901', 'F_902'],
        ['M_903', 'F_904'],
        ['M_905', 'F_906'],
      ].map(([man, woman]) => ({
        man: `TRAINER_CLASS_PKMN_TRAINER_${man ?? ''}`,
        woman: `TRAINER_CLASS_PKMN_TRAINER_${woman ?? ''}`,
      })),
    )
  })

  const fourth = {
    trainerClasses: {
      ...ENTRY.trainerClasses,
      TRAINER_CLASS_PKMN_TRAINER_M_907: 0x71,
      TRAINER_CLASS_PKMN_TRAINER_F_908: 0x72,
    },
    trainerPictures: {
      ...ENTRY.trainerPictures,
      TRAINER_CLASS_PKMN_TRAINER_M_907: 'TRAINER_SPRITE_FOURTH_M',
      TRAINER_CLASS_PKMN_TRAINER_F_908: 'TRAINER_SPRITE_FOURTH_F',
    },
  }
  const swapped = {
    ...ENTRY,
    trainerClasses: { ...ENTRY.trainerClasses, TRAINER_CLASS_PKMN_TRAINER_M_901: 0x47 },
  }

  it.each([
    ['a fourth pair', fourth],
    ['a woman before her man', swapped],
  ])('throws by name on %s', (_, roster) => {
    expect(() => ownPicturePairs(roster)).toThrow(
      'the unnamed trainer classes with a picture of their own make no three pairs',
    )
  })
})
