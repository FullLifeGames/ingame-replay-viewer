// The words and the PP of Black 2's menu (#272) over random battles of @pkmn/sim full of Taunt,
// Trick, Encore, Magic Room and Imprison, held to the simulator: the lock's words only where the
// simulator locks, and no move with PP at 0, a foe's seal that the log never showed aside. Every
// number of the game is invented.
import { PRNG, type PRNGSeed } from '@pkmn/sim'
import { describe, expect, it } from 'vitest'

import { setOf } from '../../gen5/backend/live-testing'
import { gen5, gen5Move, nameOfNumber } from '../../gen5/backend/names'
import { REPLAY_NUMBERS as NUMBERS } from '../../gen5/backend/replay.fixtures'
import { isStruggle } from '../../gen5/live-moves'
import { CopyBattle } from './live-copies-testing'

const EVS = { hp: 252, atk: 0, def: 252, spa: 0, spd: 0, spe: 0 }

type Member = readonly [species: string, moves: string[], item: string, ability?: string]

const NEAR: readonly Member[] = [
  ['Mew', ['Psychic', 'Splash', 'Soft-Boiled'], 'Choice Scarf', 'Synchronize'],
  ['Blissey', ['Splash', 'Soft-Boiled'], 'Leftovers'],
  ['Celebi', ['Giga Drain', 'Recover', 'Leech Seed'], 'Choice Specs'],
  ['Ditto', ['Transform'], 'Choice Scarf', 'Imposter'],
  ['Chansey', ['Seismic Toss', 'Soft-Boiled', 'Splash'], 'Leftovers'],
  ['Jirachi', ['Iron Head', 'Trick', 'Wish'], 'Choice Scarf', 'Serene Grace'],
]
const FAR: readonly Member[] = [
  ['Sableye', ['Taunt', 'Torment', 'Disable', 'Seismic Toss'], 'Leftovers', 'Prankster'],
  ['Whimsicott', ['Encore', 'Taunt', 'Gravity', 'Heal Block'], 'Leftovers', 'Prankster'],
  ['Alakazam', ['Magic Room', 'Trick', 'Taunt', 'Splash'], 'Choice Specs', 'Prankster'],
  ['Mismagius', ['Imprison', 'Splash', 'Soft-Boiled', 'Embargo'], 'Leftovers', 'Prankster'],
]

type Simulated = NonNullable<CopyBattle['game']['battle']['sides'][number]['active'][number]>

/** The battles in groups of ten: one test over all 30 comes too near the time a test may take. */
const GROUPS = [1, 11, 21].map((first) => Array.from({ length: 10 }, (_, i) => first + i))
const ROUNDS = 40

/** What the menus of the battles held. */
interface Count {
  menus: number
  words: number
  struggles: number
  /** Lock's words where the simulator holds no lock or the item none. */
  falseWords: string[]
  /** Real locks that the menu words by another bar. */
  otherWords: string[]
  /** Moves at 0 PP that the simulator still holds PP of. */
  falseZeros: string[]
  /** Moves that a Struggle list leaves open, and no hidden seal bars. */
  open: string[]
  /** The same, by a hidden seal: what the client cannot know. */
  hidden: number
}

/** Whether the item of the simulator's Pokémon does nothing. */
const rests = ({ field }: CopyBattle['game']['battle'], mon: Simulated): boolean =>
  !!field.pseudoWeather.magicroom || !!mon.volatiles.embargo || mon.ability === 'klutz'

/** Whether the simulator locks its Pokémon by a Choice item. */
const isLocked = (mon: Simulated): boolean =>
  !!mon.volatiles.choicelock && gen5.items.get(mon.item)?.isChoice === true

/** Holds the lock's words of the menu at `place` to the simulator. */
function lookAtWords(battle: CopyBattle, place: number, count: Count, at: string): void {
  const sim = battle.game.battle
  const mon = sim.sides[0].active[place]
  if (!mon || rests(sim, mon)) return
  const locked = isLocked(mon)
  const bars = [...battle.menu.open().barsAt(place).values()]
  const says = bars.includes('Choice')
  if (says) count.words += 1
  if (says && !locked) count.falseWords.push(at)
  if (locked && !says && bars.some(Boolean)) count.otherWords.push(at)
}

/** Holds the menu of the Pokémon at `place` to the simulator. */
function look(battle: CopyBattle, place: number, count: Count, label: string): void {
  const mon = battle.game.battle.sides[0].active[place]
  const request = battle.follow.battle.request
  if (request?.requestType !== 'move' || !mon || mon.fainted) return
  const listed = request.active[place]?.moves
  if (!listed) return
  count.menus += 1
  const at = `${label} ${mon.name}`
  lookAtWords(battle, place, count, at)
  if (isStruggle(listed)) lookAtStruggle(battle, place, count, at)
}

/** Holds the menu's PP and open moves under a list of Struggle alone to the simulator. */
function lookAtStruggle(battle: CopyBattle, place: number, count: Count, at: string): void {
  const slots = battle.game.battle.sides[0].active[place]?.moveSlots ?? []
  const model = battle.menu.open()
  const bars = model.barsAt(place)
  count.struggles += 1
  for (const shown of model.menuAt(place)) {
    const slot = slots.find(({ id }) => gen5Move(id) === shown.move)
    holdMove(count, `${at} ${nameOfNumber('move', shown.move) ?? '?'}`, {
      empty: shown.pp === 0,
      barred: bars.get(shown.move) !== undefined,
      left: slot?.pp ?? 0,
      sealed: slot?.disabled === 'hidden',
    })
  }
}

/** One move of a Struggle menu: what the menu shows of it, and what the simulator holds. */
function holdMove(
  count: Count,
  name: string,
  move: { empty: boolean; barred: boolean; left: number; sealed: boolean },
): void {
  if (move.empty && move.left > 0 && !move.sealed) count.falseZeros.push(name)
  if (move.empty || move.barred) return
  if (move.sealed) count.hidden += 1
  else count.open.push(name)
}

/** A shuffled four of `members`. */
function team(prng: PRNG, members: readonly Member[]) {
  const shuffled = [...members]
  prng.shuffle(shuffled)
  return shuffled
    .slice(0, 4)
    .map(([species, moves, item, ability = 'Natural Cure']) =>
      setOf(species, moves, { item, ability, evs: EVS }),
    )
}

function playOne(seed: number, count: Count): void {
  const prng = new PRNG(`${String(seed)},5,6,7` as PRNGSeed)
  const doubles = seed % 3 === 0
  const teams = { p1: team(prng, NEAR), p2: team(prng, FAR) }
  const format = doubles ? 'gen5doublescustomgame' : 'gen5customgame'
  const battle = new CopyBattle(teams, NUMBERS, { format })
  for (let round = 0; round < ROUNDS && !battle.game.battle.ended; round += 1) {
    const label = `seed ${String(seed)} turn ${String(battle.game.battle.turn)}`
    for (const place of doubles ? [0, 1] : [0]) look(battle, place, count, label)
    battle.auto()
  }
}

describe('the menus of random battles', () => {
  it.each(GROUPS)(
    'say the lock’s words and show no PP only where the simulator does, from seed %i',
    (...seeds) => {
      const count: Count = {
        menus: 0,
        words: 0,
        struggles: 0,
        falseWords: [],
        otherWords: [],
        falseZeros: [],
        open: [],
        hidden: 0,
      }
      for (const seed of seeds) playOne(seed, count)
      expect(count.menus).toBeGreaterThan(100)
      expect(count.words).toBeGreaterThan(20)
      expect(count.struggles).toBeGreaterThan(15)
      expect(count.falseWords).toEqual([])
      expect(count.otherWords).toEqual([])
      expect(count.falseZeros).toEqual([])
      expect(count.open).toEqual([])
    },
  )
})
