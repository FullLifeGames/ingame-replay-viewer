// The far trainer's class in Black 2 by the player's Showdown avatar (#143): the name rule of
// src/script/avatar-names.ts over the generated list of pokebw2's class names
// (build/gen5/bw2.json's `entry.trainerClasses`). The class alone picks the far trainer's sprite
// and the class word of the battle's lines. A word of digits tells twins apart in pokebw2 and is
// no part of a name, and pokebw2 spells `PKMN` where Showdown spells `pokemon`. An avatar that is
// a number spells the name Showdown's client gives it (#204). Classes of one rank that draw one
// picture count as one (`entry.trainerPictures`), and a tie by hand (trainer-picks.ts) goes before
// the name (#232). An avatar that finds no class, two pictures at one rank and a custom avatar
// keep the Youngster of the shipped save.
import { avatarFinds, nameIndex, tailKeys } from '../script/avatar-names.ts'

import type { EntryNumbers } from './bw2-numbers.ts'
import { TRAINER_PICKS, type TrainerPick, type TrainerPicks } from './trainer-picks.ts'

/** The generated classes by name, and the picture each draws. */
export type Roster = Pick<EntryNumbers, 'trainerClasses' | 'trainerPictures'>

type Classes = Roster['trainerClasses']

/** The class of the shipped save's trainer, which the opponent keeps when the avatar
 * spells none. */
export const FALLBACK_CLASS = 'TRAINER_CLASS_YOUNGSTER'

const PREFIX = 'TRAINER_CLASS_'

/** A class name's words as Showdown spells them: no prefix, no word of digits. */
function classWords(name: string): string[] {
  const words = (name.startsWith(PREFIX) ? name.slice(PREFIX.length) : name).split('_')
  return words
    .filter((word) => !/^\d+$/.test(word))
    .map((word) => (word === 'PKMN' ? 'POKEMON' : word))
}

/** A class name in a visitor's words: `TRAINER_CLASS_PKMN_BREEDER_M` as "Pokémon Breeder M". */
export const classTitle = (name: string): string =>
  classWords(name)
    .map((word) =>
      word === 'POKEMON' ? 'Pokémon' : `${word.charAt(0)}${word.slice(1).toLowerCase()}`,
    )
    .join(' ')

/** A class that pokebw2 leaves without a name of its own: a trainer's kind, a sex and a number. */
const UNNAMED = /^TRAINER_CLASS_PKMN_TRAINER_[MF]_\d+$/

/** The pairs that the pictures show, which a tie by hand names by its place. */
const PAIRS = 3

type Pair = Readonly<Record<TrainerPick['sex'], string>>

/** The unnamed classes that draw a picture no other class draws, in pairs of a man and a woman in
 * class order. Throws unless they make the three pairs that the ties count on; the message names
 * no class. */
export function ownPicturePairs({ trainerClasses, trainerPictures }: Roster): readonly Pair[] {
  const pictures = Object.values(trainerPictures)
  const drawnOnce = (name: string) =>
    pictures.indexOf(trainerPictures[name] ?? '') ===
    pictures.lastIndexOf(trainerPictures[name] ?? '')
  const own = Object.entries(trainerClasses)
    .filter(([name]) => UNNAMED.test(name) && drawnOnce(name))
    .sort(([, one], [, other]) => one - other)
    .map(([name]) => name)
  const sexes = own.map((name) => (name.includes('_TRAINER_M_') ? 'M' : 'F')).join('')
  if (sexes !== 'MF'.repeat(PAIRS)) {
    throw new Error('the unnamed trainer classes with a picture of their own make no three pairs')
  }
  return Array.from({ length: PAIRS }, (_, at) => ({
    man: own[2 * at] ?? '',
    woman: own[2 * at + 1] ?? '',
  }))
}

const INDICES = new WeakMap<Roster, (key: string) => string | undefined>()

/** The class each key finds in one list, built once per list. */
function indexOf(roster: Roster): (key: string) => string | undefined {
  let index = INDICES.get(roster)
  if (index === undefined) {
    const names = Object.keys(roster.trainerClasses)
    index = nameIndex(
      names.map((name) => [name, tailKeys(classWords(name))] as const),
      (name) => roster.trainerPictures[name] ?? name,
    )
    INDICES.set(roster, index)
  }
  return index
}

/** The class that a tie by hand gives a key, if one does. */
function tiedClass(roster: Roster, picks: TrainerPicks, key: string): string | undefined {
  const pick = Object.hasOwn(picks, key) ? picks[key] : undefined
  return pick && ownPicturePairs(roster)[pick.pair - 1]?.[pick.sex]
}

/** The class's number in the generated list; throws by name on a class it lacks. */
export function trainerClassValue(classes: Classes, name: string): number {
  const value = classes[name]
  if (value === undefined) throw new Error(`the numbers list no trainer class ${name}`)
  return value
}

/** The class a Showdown avatar is tied to or spells, by name, if any. */
export function avatarClass(
  roster: Roster,
  avatar: string | undefined,
  picks: TrainerPicks = TRAINER_PICKS,
): string | undefined {
  const spelled = indexOf(roster)
  return avatarFinds((key) => tiedClass(roster, picks, key) ?? spelled(key), avatar)
}

/** The class the far trainer takes from a Showdown avatar, by name; the fallback for none. Throws
 * by name on a list without the fallback. */
export function trainerClassOf(
  roster: Roster,
  avatar: string | undefined,
  picks: TrainerPicks = TRAINER_PICKS,
): string {
  trainerClassValue(roster.trainerClasses, FALLBACK_CLASS)
  return avatarClass(roster, avatar, picks) ?? FALLBACK_CLASS
}
