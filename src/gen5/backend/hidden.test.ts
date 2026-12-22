import type { Battle, PRNG } from '@pkmn/sim'
import { describe, expect, it } from 'vitest'

import { buildBattleScript } from '../../script/build.ts'
import type { ServerCommand } from '../server-cmd.ts'
import { CHARGE_STARTS } from './charge-lines.ts'
import { hide, show } from './charge-testing.ts'
import { drawnBattle, nameOf, namesOf } from './drawn-testing.ts'
import { cmd } from './effect-testing.ts'
import { hiddenMons } from './hidden.ts'
import { writeScript } from './moves.ts'
import { REPLAY_NUMBERS as NUMBERS } from './replay.fixtures.ts'

describe('hiddenMons', () => {
  const followed = (...events: ServerCommand[][]) => {
    const mons = hiddenMons()
    for (const commands of events) mons.follow(commands)
    return mons
  }

  it('keeps who is hidden until it shows, faints or leaves', () => {
    expect(followed([hide(4)]).has(4)).toBe(true)
    for (const end of [show(4), cmd('SC_FAINT', 4), cmd('SC_OP_CLEAR_FOR_SWITCH', 4)]) {
      expect(followed([hide(4)], [end]).has(4)).toBe(false)
    }
    expect(followed([hide(4)], [show(5)]).has(4)).toBe(true)
  })

  it('holds the second of two that one event hides, until either is free', () => {
    const caught = [hide(4), hide(7)]
    expect(followed(caught).heldBy(4)).toBe(7)
    expect(followed(caught).heldBy(7)).toBeUndefined()
    expect(followed([hide(4)], [hide(7)]).heldBy(4)).toBeUndefined()
    expect(followed(caught).released(7)).toBe(false)
    for (const end of [show(7), cmd('SC_FAINT', 7), cmd('SC_FAINT', 4)]) {
      const mons = followed(caught, [end])
      expect([mons.heldBy(4), mons.released(7)]).toEqual([undefined, true])
    }
    expect(followed(caught, [show(7)], caught).released(7)).toBe(false)
  })
})

// Scenes: drawn doubles full of two-turn moves and of what breaks them: a paralysis, confusion,
// a faint, Gravity and Smack Down. As each turn begins, the game must hide those Pokémon that
// @pkmn/sim holds out of reach. With No Guard, which lets a Pokémon be taken up twice as the game
// never does, it must hide no other.
const POOL = [
  ...['Sky Drop', 'Sky Drop', 'Sky Drop', 'Fly', 'Dig', 'Dive', 'Bounce', 'Shadow Force'],
  ...['Razor Wind', 'Skull Bash', 'Solar Beam', 'Thunder', 'Gravity', 'Smack Down', 'Spore'],
  ...['Thunder Wave', 'Confuse Ray', 'Earthquake', 'Twister', 'Toxic', 'Attract', 'Roar'],
]
const SPECIES = ['Dragonite', 'Snorlax', 'Tyranitar', 'Zapdos', 'Gengar', 'Machamp', 'Blissey']
const FOES = ['Skarmory', 'Salamence', 'Starmie', 'Scizor', 'Umbreon', 'Hydreigon', 'Weavile']
const TURNS = 24

/** Whether a Pokémon stands out of reach in the simulator: it charges a move that hides its user.
 * */
const charges = ({ volatiles }: Battle['p1']['active'][number]) =>
  Object.keys(volatiles).some((id) => CHARGE_STARTS[id]?.hides && 'twoturnmove' in volatiles)

/** The Pokémon out of sight in `battle`, as `p1 Dragonite`: the users, and Sky Drop's targets. */
function awayIn(battle: Battle): string[] {
  const users = battle.getAllActive().filter(charges)
  const held = users.flatMap(({ volatiles }) => {
    const source: unknown = 'skydrop' in volatiles ? volatiles.twoturnmove?.source : undefined
    const target = battle.getAllActive().find((one) => one === source)
    return target && !target.fainted ? [target] : []
  })
  return [...new Set([...users, ...held])].map(nameOf).sort()
}

/** The set that a team member gets beside its moves. */
const restOf = (noGuard: boolean) => (prng: PRNG, at: number) => ({
  gender: at % 2 === 0 ? 'M' : 'F',
  level: prng.sample([40, 70, 100]),
  ...(noGuard && at % 2 === 0 && { ability: 'No Guard' }),
})

/** Who the game hides as each turn of `log` begins. */
function hiddenIn(log: string): Map<number, string[]> {
  const script = buildBattleScript(log)
  const names = namesOf(script)
  const turns = new Map(
    script.events.flatMap((event) => (event.kind === 'turn' ? [[event.line, event.number]] : [])),
  )
  const mons = hiddenMons()
  const found = new Map<number, string[]>()
  for (const { line, commands } of writeScript(script, NUMBERS).actions.flat()) {
    mons.follow(commands)
    const turn = turns.get(line)
    const hidden = [...names].flatMap(([monId, name]) => (mons.has(monId) ? [name] : []))
    if (turn !== undefined) found.set(turn, hidden.sort())
  }
  return found
}

/** Who is out of sight as each turn of thirty drawn battles begins, in the simulator and in the
 * game. */
const turnsOf = (noGuard: boolean) =>
  Array.from({ length: 30 }, (_, i) => i + 1).flatMap((seed) => {
    const draw = { near: SPECIES, far: FOES, pool: POOL, rounds: TURNS, rest: restOf(noGuard) }
    const { log, kept: away } = drawnBattle(seed, draw, awayIn)
    const hidden = hiddenIn(log)
    return [...away].map(([turn, names]) => ({ seed, turn, names, game: hidden.get(turn) ?? [] }))
  })

describe('who is out of sight as each turn begins', () => {
  it('is who the simulator holds out of reach', { timeout: 60_000 }, () => {
    const turns = turnsOf(false)
    expect(turns.map(({ game, ...one }) => ({ ...one, names: game }))).toEqual(
      turns.map(({ seed, turn, names }) => ({ seed, turn, names })),
    )
    expect(turns.flatMap(({ names }) => names).length).toBeGreaterThan(100)
  })

  it('is no other through No Guard', { timeout: 60_000 }, () => {
    const turns = turnsOf(true)
    const left = turns.filter(({ names, game }) => game.some((name) => !names.includes(name)))
    expect(left).toEqual([])
    expect(turns.flatMap(({ game }) => game).length).toBeGreaterThan(100)
  })
})
