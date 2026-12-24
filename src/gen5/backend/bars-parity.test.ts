import { describe, expect, it } from 'vitest'

import {
  type BarBattle,
  COPIED,
  emptyTally,
  FollowedBars,
  LOCKED,
  ONE_OF_TWO_LEFT,
  SWAPPED,
  type Tally,
} from './bars-battle-testing.ts'
import { REPLAY_NUMBERS } from './replay.fixtures.ts'
import type { ReplayNumbers } from './replay.ts'

// Battles of @pkmn/sim, singles and doubles, whose moves bar other moves, built after each message
// of a growing log as the page builds them. At every request for a move, the menu that our commands
// alone give the client (menu-testing.ts) stands beside the simulator's own record of what is
// barred. A bar too many can stop a live battle, so none may stand; a bar too few costs the game's
// words, and only a move that a foe's Imprison seals and that the log never showed may lack one.

/** REPLAY_NUMBERS with the turns that Showdown gives each condition, so that the client's counts
 * run out with the simulator's; scripts/gen5-bars-real.test.ts takes the game's own. */
const NUMBERS: ReplayNumbers = (() => {
  const { effects } = REPLAY_NUMBERS
  const { step } = effects.turnCheck.turns
  const turns = (count: number, over: number) => count * step + over
  const { encore, taunt, disable } = effects.moveConditions
  const moveConditions = {
    ...effects.moveConditions,
    encore: { ...encore, base: turns(3, 72), acted: step },
    taunt: { ...taunt, base: turns(3, 80), acted: step },
    disable: { ...disable, base: turns(4, 48), acted: step },
    healBlock: turns(5, 64),
  }
  return { ...REPLAY_NUMBERS, effects: { ...effects, moveConditions } }
})()

/** The seeds, chosen so that every bar and scene below occurs. A Zoroark stands among the foes of
 * the even singles; in a double the backend stops where a Pokémon comes in beside its own
 * likeness. */
const SINGLES = [1, 5, 22, 39, 46, 51, 80, 88]
const DOUBLES = [6, 9, 10, 12, 28]
/** Doubles whose foes all know Imprison and U-turn. */
const SEALING = [17, 24]
const TURNS = 22

function played(battles: readonly BarBattle[]): Tally {
  const tally = emptyTally()
  for (const battle of battles) new FollowedBars(battle, NUMBERS, tally).play(TURNS)
  return tally
}
const singles = SINGLES.map((seed) => ({ seed, doubles: false, zoroark: seed % 2 === 0 }))
const doubles = [
  ...DOUBLES.map((seed) => ({ seed, doubles: true })),
  ...SEALING.map((seed) => ({ seed, doubles: true, sealing: true })),
]
const BARS = ['Torment', 'Disable', 'Heal Block', 'Imprison', 'Gravity', 'Encore', 'Taunt']

describe.each([
  ['singles', singles, [...BARS, LOCKED, COPIED]],
  ['doubles', doubles, [...BARS, LOCKED, ONE_OF_TWO_LEFT, SWAPPED, COPIED]],
])('the moves barred in %s', (_, battles, scenes) => {
  // Each battle throws where a later build changes a block that played, and where Showdown refuses
  // the game's Struggle.
  it("the game's menu bars what Showdown bars", { timeout: 60_000 }, () => {
    const tally = played(battles)
    expect(tally.mismatches).toEqual([])
    expect(scenes.filter((scene) => !tally.bars.has(scene))).toEqual([])
    expect(tally.struggles).toBeGreaterThan(0)
  })
})
