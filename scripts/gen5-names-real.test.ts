// The maps from Showdown's names (src/gen5/backend/names.ts) on pokebw2's real lists and forms:
// build/gen5/bw2.json, which scripts/gen5-bw2.ts generates from the pinned checkout. CI fetches the
// pin and generates the file before the check, so there a missing file fails the guard; on a
// machine without it the spec skips. CI's log is public, so every assertion compares names and
// truth values: a failure prints Showdown's names and pokebw2's constant names, never a number.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { Generations, type TypeName } from '@pkmn/data'
import { Dex } from '@pkmn/dex'
import { describe, expect, it } from 'vitest'

import {
  ACCEPTED_RENAMES,
  constantMatches,
  gameName,
  gen5Ability,
  gen5Form,
  gen5Item,
  gen5Move,
  gen5Nature,
  gen5Species,
  gen5Type,
  type NameKind,
} from '../src/gen5/backend/names.ts'
import type { Bw2Numbers, FormNumbers, PkmNumbers } from '../src/gen5/bw2-numbers.ts'
import { avatarClass, classTitle, ownPicturePairs } from '../src/gen5/trainer-class.ts'
import type { TrainerPicks } from '../src/gen5/trainer-picks.ts'
import { avatarName, keyOf } from '../src/script/avatar-names.ts'
import { CLASS_WORDS, listedReader } from './gen5-bw2-source.ts'
import { GEN5_PATHS } from './gen5-paths.ts'

const FILE = GEN5_PATHS.bw2Json

// Scene: CI must never pass with the spec on the real lists skipped.
it.runIf(Boolean(process.env.CI))('finds build/gen5/bw2.json under CI', () => {
  expect(existsSync(FILE), 'build/gen5/bw2.json exists').toBe(true)
})

interface RealNumbers {
  pkm: PkmNumbers
  forms: FormNumbers
  entry: Bw2Numbers['entry']
}
let cached: RealNumbers | undefined
const file = (): RealNumbers => (cached ??= JSON.parse(readFileSync(FILE, 'utf8')) as RealNumbers)
const real = (): PkmNumbers => file().pkm

type GenerationsDex = ConstructorParameters<typeof Generations>[0]
const gen5 = new Generations(Dex as GenerationsDex).get(5)

/** Each kind's Gen 5 entries in @pkmn by name, and its map. */
const KINDS: Record<NameKind, { names: () => string[]; map: (name: string) => number }> = {
  species: {
    names: () => [...gen5.species].filter((one) => !one.forme).map((one) => one.name),
    map: (name) => gen5Species(name).num,
  },
  move: { names: () => [...gen5.moves].map((one) => one.name), map: gen5Move },
  item: { names: () => [...gen5.items].map((one) => one.name), map: gen5Item },
  ability: { names: () => [...gen5.abilities].map((one) => one.name), map: gen5Ability },
}
const LISTS = { species: 'species', move: 'moves', item: 'items', ability: 'abilities' } as const

/** The constants of a kind's list at the number a Showdown name maps to. */
function constantsOf(kind: NameKind, name: string): string[] {
  const num = KINDS[kind].map(name)
  const list = real()[LISTS[kind]]
  return Object.keys(list).filter((constant) => list[constant] === num)
}

/** Whether some constant at a name's number matches it, plainly or under the game's own name. */
const matched = (kind: NameKind, name: string, game = gameName(kind, name)) =>
  constantsOf(kind, name).some((constant) => constantMatches(constant, game))

const plainly = (kind: NameKind, name: string) => matched(kind, name, name)

/** A name that fails, beside the constants at its number. */
const shown = (kind: NameKind, name: string) => `${name}: ${constantsOf(kind, name).join('/')}`

/** The moves whose game name comes from the Hidden Power rule rather than the renames. */
const typedHiddenPowers = () => {
  const renamed = new Set(ACCEPTED_RENAMES.move.map(([showdown]) => showdown))
  return KINDS.move.names().filter((name) => gameName('move', name) !== name && !renamed.has(name))
}

/** Whether a nature misses its constant in the generated list. */
function natureFails(natures: PkmNumbers['natures'], name: string): boolean {
  try {
    gen5Nature(natures, name)
    return false
  } catch {
    return true
  }
}

/** The number of a type in the generated list, or undefined where it misses its constant. */
function typeOf(types: PkmNumbers['types'], name: TypeName): number | undefined {
  try {
    return gen5Type(types, name)
  } catch {
    return undefined
  }
}

/** Every forme of @pkmn's Gen 5 data, by name: each Gen 5 species in a base species'
 * `formeOrder` other than the base, the formes that change only the look among them. The list
 * copies the generator's selection (`gen5FormeOrders`) on purpose, as an oracle of its own: when
 * a first draft took `[...gen5.species]` and missed the look-only formes, this spec failed by
 * name. */
const gen5Formes = (): string[] =>
  [...gen5.species]
    .filter((one) => one.name === one.baseSpecies)
    .flatMap((base) => base.formeOrder ?? [])
    .filter((name) => gen5.species.get(name)?.name === name && gen5.species.get(name)?.forme)

/** Whether `gen5Form` finds no form of a forme in the generated table. */
function formFails(forms: FormNumbers, name: string): boolean {
  try {
    gen5Form(forms, name)
    return false
  } catch {
    return true
  }
}

describe.skipIf(!existsSync(FILE))("the maps on pokebw2's lists", () => {
  it.each(Object.keys(KINDS) as NameKind[])(
    'give every Gen 5 %s of @pkmn a constant of its name',
    (kind) => {
      const names = KINDS[kind].names()
      expect(names.length > 0, `@pkmn has Gen 5 entries of the kind ${kind}`).toBe(true)
      const failing = names.filter((name) => !matched(kind, name)).map((name) => shown(kind, name))
      expect(failing).toEqual([])
    },
  )

  // Scene: pokebw2 or @pkmn renames an entry back, and the rename stays behind unneeded.
  it.each(['move', 'item'] as const)('still need every accepted %s rename', (kind) => {
    const stale = ACCEPTED_RENAMES[kind]
      .filter(([showdown]) => plainly(kind, showdown))
      .map(([showdown]) => shown(kind, showdown))
    expect(stale).toEqual([])
  })

  it('still need the rule for the typed Hidden Powers', () => {
    const typed = typedHiddenPowers()
    expect(typed.length > 0, '@pkmn has typed Hidden Powers in Gen 5').toBe(true)
    const stale = typed.filter((name) => plainly('move', name)).map((name) => shown('move', name))
    expect(stale).toEqual([])
  })

  it('give every Gen 5 nature of @pkmn its constant by name', () => {
    const { natures } = real()
    const names = [...gen5.natures].map((one) => one.name)
    const failing = names.filter((name) => natureFails(natures, name))
    expect(failing).toEqual([])
    expect(Object.keys(natures).length === names.length, 'one constant per nature').toBe(true)
  })

  // Scene (#269): a foe of any type joins a running battle, and the battle's Pokémon takes its types.
  it('give every Gen 5 type of @pkmn its constant by name, apart from the others', () => {
    const { types } = real()
    const names = [...gen5.types].map((one) => one.name)
    expect(names.length > 0, '@pkmn has Gen 5 types').toBe(true)
    const numbers = new Map(names.map((name) => [name, typeOf(types, name)]))
    expect(names.filter((name) => numbers.get(name) === undefined)).toEqual([])
    expect(new Set(numbers.values()).size === names.length, 'a number for each type').toBe(true)
  })

  // Scene: a replay names any forme of Gen 5, and the party writes its form (#140).
  it('give every Gen 5 forme of @pkmn a form off the base form, by name', () => {
    const { forms } = file()
    const formes = gen5Formes()
    expect(formes.length > 0, '@pkmn has Gen 5 formes').toBe(true)
    expect(formes.filter((name) => formFails(forms, name))).toEqual([])
    const atBase = formes.filter((name) => !formFails(forms, name) && gen5Form(forms, name) === 0)
    expect(atBase).toEqual([])
    expect(Object.keys(forms).filter((name) => !formes.includes(name))).toEqual([])
  })
})

// Scene (#204): an avatar that is a number finds a class by the name Showdown's client gives it,
// and the class's word in a visitor's list ("Wattson", beside the player's name) has to be the
// game's own for that class. The game's words come from the fetched files at run time; no word
// of the game stands in the tree, and a failure names a class constant, never a word.
const WORDS = join(GEN5_PATHS.pokebw2, CLASS_WORDS)

/** The letters of a word alone: no accent, no space, no case. */
const plain = (text: string): string => keyOf(text.normalize('NFD'))

/** The game's own word for a class constant, from the fetched file of that class. */
function wordOf(constant: string): string {
  const read = listedReader(GEN5_PATHS.pokebw2)
  const file = `${CLASS_WORDS}${constant.replace(/^TRAINER_CLASS_/, '').toLowerCase()}.json`
  return (JSON.parse(read(file)) as { name: string }).name
}

/** The avatars that are a number of Showdown's client. */
const NUMBERS = Array.from({ length: 400 }, (_, i) => String(i))

/** The classes that a number of Showdown's client or Wattson's Gen 3 avatar finds. */
function foundClasses(): string[] {
  const { entry } = file()
  const avatars = [...NUMBERS, 'wattson-gen3']
  const found = avatars.flatMap((avatar) => avatarClass(entry, avatar) ?? [])
  return [...new Set(found)]
}

it.runIf(Boolean(process.env.CI))("finds pokebw2's class words under CI", () => {
  expect(existsSync(WORDS), "pokebw2's folder of class words exists").toBe(true)
})

describe.skipIf(!existsSync(FILE) || !existsSync(WORDS))("the class words on pokebw2's own", () => {
  it('give each class a number finds a title that holds the words of the game', () => {
    const classes = foundClasses()
    expect(classes.length > 100, 'the numbers of the library find over a hundred classes').toBe(
      true,
    )
    const apart = classes.filter((name) => !plain(classTitle(name)).includes(plain(wordOf(name))))
    expect(apart).toEqual([])
  })

  // Scene: a number finds a class of the game, but another trainer's. A name's end after its first
  // "-" tells one trainer's pictures apart and is no part of a class. A tie by hand goes to a
  // class without a name, so the table stays out here.
  it('belong to a class that spells the name of its number', () => {
    const { entry } = file()
    const apart = NUMBERS.map(avatarName).filter((name) => {
      const found = avatarClass(entry, name, {})
      return (
        found !== undefined && !plain(classTitle(found)).includes(keyOf(name.replace(/-.*/, '')))
      )
    })
    expect(apart).toEqual([])
  })

  it('hold no class of the game that has no data', () => {
    expect(foundClasses().filter((name) => name.includes('NO_DATA'))).toEqual([])
  })

  it("find Wattson's class by his Gen 3 avatar and by his number", () => {
    const { entry } = file()
    expect(avatarClass(entry, 'wattson-gen3')).toBe('TRAINER_CLASS_WATTSON')
    expect(avatarClass(entry, '282')).toBe('TRAINER_CLASS_WATTSON')
    expect(plain(wordOf('TRAINER_CLASS_WATTSON'))).toBe('wattson')
  })
})

// Scene (#232): the pictures tell two classes of one name apart, or show that they are one, and
// the classes with no name of their own are tied by their pictures. A class's name there holds a
// number of the game, so every assertion compares truth values alone.
describe.skipIf(!existsSync(FILE))("the class pictures on pokebw2's own", () => {
  const found = (avatar: string, picks?: TrainerPicks) => avatarClass(file().entry, avatar, picks)

  it('name a picture for every class', () => {
    const { trainerClasses, trainerPictures } = file().entry
    const apart = Object.keys(trainerClasses).filter((name) => !trainerPictures[name])
    expect(apart.length === 0).toBe(true)
  })

  it('pair the unnamed classes with a picture of their own in three pairs', () => {
    expect(ownPicturePairs(file().entry).length === 3).toBe(true)
  })

  // Scene: two classes of one rank draw one picture, and one of a tie of two pictures stays out.
  it.each(['colress', 'harlequin', 'ingo', 'emmet'])('find %s a class', (avatar) => {
    expect(found(avatar) !== undefined).toBe(true)
  })

  // Scene: the ties of the tree (#243).
  it('give each of the six tied avatars a class of its own', () => {
    const avatars = [
      'nate-wonderlauncher',
      'rosa-wonderlauncher',
      'hilbert',
      'hilda',
      'hilbert-wonderlauncher',
      'hilda-wonderlauncher',
    ]
    const classes = avatars.map((avatar) => found(avatar))
    expect(classes.every((name) => name !== undefined)).toBe(true)
    expect(new Set(classes).size === avatars.length).toBe(true)
    // Without the table the two that Showdown gives by default spell no class.
    expect(found('hilbert', {}) === undefined && found('hilda', {}) === undefined).toBe(true)
  })
})
