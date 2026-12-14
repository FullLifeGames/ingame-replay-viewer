import { describe, expect, it } from 'vitest'

import { GEN5_EFFECT_LINES } from './effect-lines.ts'
import { cmd, FAR, NEAR } from './effect-testing.ts'
import { doublePlayed, gone, NAMES, said, singlePlayed, used } from './hit-item-testing.ts'
import { GEN5_LINES } from './lines.ts'
import { gen5Item, gen5Move } from './names.ts'
import { REPLAY_NUMBERS as NUMBERS } from './replay.fixtures.ts'
import { seedsOf, simulated } from './sim-testing.ts'

// CommonGemDecide spends the Gem as ServerControl_DamageMove opens (#202): after the move's line
// and the lines of the targets taken out, before the look. The single's logs come from @pkmn/sim:
// Dugtrio, mon ID 40, holds the Gem, Tyranitar, mon ID 10, dances.
const DUGTRIO = NEAR.firstMonId
const { posNone } = NUMBERS.battle

/** What a Gem writes for the move that `user` strengthens with it. */
const gem = (user: number, item: string, move: string) => [
  used(user),
  said(GEN5_EFFECT_LINES.gemStrengthened, gen5Item(item), gen5Move(move)),
  ...gone(user, item),
]

const holding = (item: string, ...moves: string[]) => ({ moves, rest: { item } })
const DANCE = { moves: ['Swords Dance'] }

describe('a Gem on a move at one target', () => {
  const log = simulated(holding('Ground Gem', 'Earthquake'), DANCE, [[1, 1]])
  const { commands, unplayed } = singlePlayed(log)

  it('goes between the line of the move and its look, and is used up', () => {
    expect(log.some((line) => line.includes('[from] gem'))).toBe(true)
    expect(commands.slice(0, 6)).toEqual([
      cmd('SC_MOVE_MSG', DUGTRIO, gen5Move('Earthquake')),
      ...gem(DUGTRIO, 'Ground Gem', 'Earthquake'),
      cmd('SC_MOVE_ANIM', NEAR.pos, FAR.pos, gen5Move('Earthquake'), 0),
    ])
    expect(unplayed).toEqual([])
  })

  it('is spent once: the next move of its type plays with no Gem', () => {
    const twice = simulated(holding('Ground Gem', 'Bulldoze'), DANCE, [
      [1, 1],
      [1, 1],
    ])
    const names = singlePlayed(twice).commands.map(({ command }) => command)
    expect(names.filter((one) => one === NAMES.used)).toHaveLength(1)
    expect(names.filter((one) => one === 'SC_MOVE_ANIM').length).toBeGreaterThan(1)
  })
})

// Scene: Stone Edge with a Rock Gem misses. Neither Showdown nor the game spends the Gem:
// ServerControl_DamageMove never runs with no target left.
describe('a Gem on a move that misses', () => {
  it('stays, with no line and no look', () => {
    const log = seedsOf(20)
      .map((seed) => simulated(holding('Rock Gem', 'Stone Edge'), DANCE, [[1, 1]], seed))
      .find((lines) => lines.some((line) => line.startsWith('|-miss|')))
    if (log === undefined) throw new Error('no seed misses')
    expect(log.some((line) => line.includes('Gem'))).toBe(false)
    const { commands } = singlePlayed(log)
    expect(commands.slice(0, 2)).toEqual([
      cmd('SC_MOVE_MSG', DUGTRIO, gen5Move('Stone Edge')),
      said(GEN5_LINES.avoided, FAR.firstMonId),
    ])
    expect(commands.map(({ command }) => command)).not.toContain(NAMES.used)
  })
})

// Scene: Alice's Dugtrio spends a Rock Gem on a Rock Slide that Tyranitar avoids and Zapdos takes
// (@pkmn/sim writes the miss ahead of the Gem, the order of the server).
describe('a Gem on a spread move', () => {
  it('goes after the line of a target that avoids it and before the look at the others', () => {
    const { commands, unplayed } = doublePlayed(
      '|move|p1a: Dugtrio|Rock Slide|p2b: Zapdos|[spread] p2b',
      '|-miss|p1a: Dugtrio|p2a: Tyranitar',
      '|-enditem|p1a: Dugtrio|Rock Gem|[from] gem|[move] Rock Slide',
      '|-supereffective|p2b: Zapdos',
      '|-damage|p2b: Zapdos|40/100',
    )
    expect(commands.slice(0, 7)).toEqual([
      cmd('SC_MOVE_MSG', 40, gen5Move('Rock Slide')),
      said(GEN5_LINES.avoided, 10),
      ...gem(40, 'Rock Gem', 'Rock Slide'),
      cmd('SC_MOVE_ANIM', 1, posNone, gen5Move('Rock Slide'), 0),
    ])
    expect(unplayed).toEqual([])
  })
})

// Scene: Bone Rush with a Ground Gem. ServerControl_DamageMove spends the Gem once, ahead of
// ServerControl_DamageMultiHit's loop.
describe('a Gem on a multi-hit', () => {
  it('goes before the first hit, once', () => {
    const { commands, unplayed } = singlePlayed(
      seedsOf(20)
        .map((seed) => simulated(holding('Ground Gem', 'Bone Rush'), DANCE, [[1, 1]], seed))
        .find((lines) => lines.some((line) => line.startsWith('|-hitcount|'))) ?? [],
    )
    expect(commands.slice(0, 6)).toEqual([
      cmd('SC_MOVE_MSG', DUGTRIO, gen5Move('Bone Rush')),
      ...gem(DUGTRIO, 'Ground Gem', 'Bone Rush'),
      cmd('SC_MOVE_ANIM', NEAR.pos, FAR.pos, gen5Move('Bone Rush'), 0),
    ])
    expect(commands.filter(({ command }) => command === NAMES.used)).toHaveLength(1)
    expect(unplayed).toEqual([])
  })
})

// Scene: Solar Beam fires at once in sun. ServerControl_StartChargeTurn puts the charge's line and
// look first; the release's look is the one ServerControl_DamageAllTargets reserves after the Gem.
describe('a Gem on a charge skip', () => {
  const { commands, unplayed, lines } = singlePlayed([
    '|move|p1a: Dugtrio|Solar Beam||[still]',
    '|-prepare|p1a: Dugtrio|Solar Beam',
    '|-anim|p1a: Dugtrio|Solar Beam|p2a: Tyranitar',
    '|-enditem|p1a: Dugtrio|Grass Gem|[from] gem|[move] Solar Beam',
    '|-supereffective|p2a: Tyranitar',
    '|-damage|p2a: Tyranitar|40/100',
  ])

  it('goes between the look of the charge and the look of the release', () => {
    const beam = gen5Move('Solar Beam')
    expect(commands.slice(0, 8)).toEqual([
      cmd('SC_MOVE_MSG', DUGTRIO, beam),
      said(GEN5_EFFECT_LINES.absorbedLight, DUGTRIO),
      cmd('SC_MOVE_ANIM', NEAR.pos, FAR.pos, beam, 0),
      ...gem(DUGTRIO, 'Grass Gem', 'Solar Beam'),
      cmd('SC_MOVE_ANIM', NEAR.pos, FAR.pos, beam, NUMBERS.flow.chargeRelease),
    ])
    expect(unplayed).toEqual([])
  })

  it('shows every line of the action in its block', () => {
    expect(lines).toEqual([0, 1, 2, 3, 5])
  })
})

// Scene: Tyranitar's Substitute takes the hit that the Gem strengthens.
describe('a Gem on a hit that a doll takes', () => {
  it('goes before the look, and the doll takes the hit', () => {
    const { commands, unplayed } = singlePlayed([
      '|move|p1a: Dugtrio|Earthquake|p2a: Tyranitar',
      '|-enditem|p1a: Dugtrio|Ground Gem|[from] gem|[move] Earthquake',
      '|-end|p2a: Tyranitar|Substitute',
    ])
    const names = commands.map(({ command }) => command)
    expect(names.slice(0, 7)).toEqual([
      'SC_MOVE_MSG',
      NAMES.used,
      'SC_MSG_STD',
      'SC_OP_SET_ITEM',
      'SC_OP_CONSUME_ITEM',
      'SC_MOVE_ANIM',
      'SC_DAMAGE_EFFECT',
    ])
    expect(unplayed).toEqual([])
  })
})

describe('a Gem that does not play', () => {
  it('is listed with the action of a called move', () => {
    const { commands, unplayed } = singlePlayed([
      '|move|p1a: Dugtrio|Copycat|p1a: Dugtrio',
      '|move|p1a: Dugtrio|Earthquake|p2a: Tyranitar|[from] move: Copycat',
      '|-enditem|p1a: Dugtrio|Ground Gem|[from] gem|[move] Earthquake',
      '|-damage|p2a: Tyranitar|40/100',
    ])
    expect(unplayed).toEqual([1, 2, 3])
    expect(commands.map(({ command }) => command)).not.toContain(NAMES.used)
  })
})

// Only a Gem that the user of the move spends on it (`[from] gem`) holds the look back.
describe('a Gem that the move does not spend', () => {
  it.each([
    ['one of another Pokémon', '|-enditem|p2a: Tyranitar|Ground Gem|[from] gem|[move] Earthquake'],
    ['one that ends by another cause', '|-enditem|p1a: Dugtrio|Ground Gem|[from] move: Fling'],
  ])('leaves the look with the line of the move: %s', (_, ended) => {
    const { commands, unplayed } = singlePlayed([
      '|move|p1a: Dugtrio|Earthquake|p2a: Tyranitar',
      ended,
      '|-damage|p2a: Tyranitar|40/100',
    ])
    expect(commands.slice(0, 2).map(({ command }) => command)).toEqual([
      'SC_MOVE_MSG',
      'SC_MOVE_ANIM',
    ])
    expect(commands.map(({ message }) => message)).not.toContain(
      said(GEN5_EFFECT_LINES.gemStrengthened).message,
    )
    expect(unplayed).toEqual([1])
  })
})
