// The ability a live battle's pop-up draws (#272). The game drops an ability as its Pokémon leaves
// and reads the party again as it comes back, and a copy takes the ability its target holds then,
// so each pop-up must hold the ability that its own line of the log names. Battles of @pkmn/sim,
// the client followed command by command (jump-client-testing.ts). Every number of the game is
// invented.
import { PRNG, type PokemonSet } from '@pkmn/sim'
import { describe, expect, it } from 'vitest'

import { buildBattleScript } from '../../script/build'
import { catchUp } from './jump'
import { ClientModel } from './jump-client-testing'
import { buildLiveReplay, type LiveStart, liveStart, newBlocks } from './live-replay'
import { type LiveGame, playRound, setOf, startedBattle } from './live-testing'
import { gen5Ability } from './names'
import type { Gen5Block, Gen5Replay } from './replay'
import { REPLAY_NUMBERS as NUMBERS } from './replay.fixtures'
import { clientOf, monIdOf } from './slots'

const ID = 'battle-gen5customgame-1'
const DOUBLES = 'gen5doublescustomgame'
type Teams = Parameters<typeof startedBattle>[0]

const EVS = { hp: 252, atk: 0, def: 252, spa: 0, spd: 0, spe: 0 }
const mon = (species: string, moves: readonly string[], ability: string) =>
  setOf(species, moves, { ability, evs: EVS })

const BLISSEY = mon('Blissey', ['Splash', 'Seismic Toss'], 'Natural Cure')
const SNORLAX = mon('Snorlax', ['Splash', 'Tackle'], 'Thick Fat')
const DITTO = mon('Ditto', ['Transform'], 'Imposter')
const LANDORUS = mon('Landorus-Therian', ['Splash', 'Toxic'], 'Intimidate')

/** A pop-up: the Pokémon by mon ID and the ability it holds as it opens. */
interface Popup {
  readonly monId: number
  readonly ability: number | undefined
}

const monIdAt = (side: 'near' | 'far', slot: number) =>
  monIdOf(NUMBERS.battle.monIds, clientOf(NUMBERS.battle.single, side), slot)

/** The pop-ups of `blocks` with what the client holds, after `before` of them. */
function popupsOf(replay: Gen5Replay, blocks: readonly Gen5Block[] = replay.blocks) {
  const model = new ClientModel(NUMBERS, replay)
  const popups: (Popup & { readonly lines: readonly number[] })[] = []
  for (const { commands, lines } of blocks) {
    for (const command of commands) {
      const [monId = NaN] = command.args
      if (command.command === 'SC_ABILITY_POPUP_IN') {
        popups.push({ monId, ability: model.mons.get(monId)?.ability, lines })
      }
      model.follow([command])
    }
  }
  return popups
}

/** A battle of `teams` after the turns of both players' choices, with its live replay. */
function played(teams: Teams, turns: readonly (readonly [string, string])[], format?: string) {
  const { game, request, script } = startedBattle(teams, format === undefined ? {} : { format })
  const start = liveStart(script, request, NUMBERS, ID)
  for (const choices of turns) {
    for (const [at, player] of (['p1', 'p2'] as const).entries()) {
      expect(game.battle.choose(player, choices[at] ?? '')).toBe(true)
    }
    game.battle.sendUpdates()
  }
  const replay = buildLiveReplay(buildBattleScript(game.live.p1.log, 'p1'), NUMBERS, start)
  return { game, start, replay }
}

const shown = (replay: Gen5Replay) => popupsOf(replay).map(({ monId, ability }) => [monId, ability])

const named = (side: 'near' | 'far', slot: number, ...abilities: string[]) =>
  abilities.map((ability) => [monIdAt(side, slot), gen5Ability(ability)])

/** The player's Pokémon stays and the foe swaps its two each turn. */
const FOE_SWAPS = [
  ['move 1', 'switch 2'],
  ['move 1', 'switch 2'],
  ['move 1', 'switch 2'],
] as const

const DITTO_TWICE = { p1: [BLISSEY], p2: [SNORLAX, DITTO] }

describe('the ability of a pop-up', () => {
  it('is Imposter both times a foe’s Ditto comes in', () => {
    const { replay } = played(DITTO_TWICE, FOE_SWAPS)
    expect(shown(replay)).toEqual(named('far', 1, 'Imposter', 'Imposter'))
  })

  it('is Intimidate both times a foe’s Landorus comes in', () => {
    const { replay } = played({ p1: [BLISSEY], p2: [SNORLAX, LANDORUS] }, FOE_SWAPS)
    expect(shown(replay)).toEqual(named('far', 1, 'Intimidate', 'Intimidate'))
  })

  it('is Trace, then the ability it traced, both times a foe’s Porygon2 comes in', () => {
    const lead = mon('Gyarados', ['Splash'], 'Intimidate')
    const porygon = mon('Porygon2', ['Splash'], 'Trace')
    const { replay } = played({ p1: [lead], p2: [SNORLAX, porygon] }, FOE_SWAPS)
    const porygonPopups = shown(replay).filter(([monId]) => monId === monIdAt('far', 1))
    expect(porygonPopups).toEqual(named('far', 1, 'Trace', 'Intimidate', 'Trace', 'Intimidate'))
  })

  // Scene: the player's Ditto turns into the foe's Ferrothorn, whose Iron Barbs no line showed, and
  // the foe hits it.
  it('is the copied ability that no line showed before', () => {
    const ferrothorn = mon('Ferrothorn', ['Splash', 'Tackle'], 'Iron Barbs')
    const { replay } = played({ p1: [SNORLAX, DITTO], p2: [ferrothorn] }, [
      ['switch 2', 'move 1'],
      ['move 1', 'move 2'],
    ])
    expect(shown(replay).at(-1)).toEqual(named('near', 1, 'Iron Barbs')[0])
  })

  // Scene: the foe's Mew turns into the player's Landorus, leaves, comes back and is poisoned.
  it('is Synchronize for a Mew that copied Intimidate before', () => {
    const mew = mon('Mew', ['Transform', 'Splash'], 'Synchronize')
    const blissey = mon('Blissey', ['Toxic', 'Splash'], 'Natural Cure')
    const { replay } = played({ p1: [LANDORUS, blissey], p2: [SNORLAX, mew] }, [
      ['move 1', 'switch 2'],
      ['move 1', 'move 1'],
      ['move 1', 'switch 2'],
      ['move 1', 'switch 2'],
      ['switch 2', 'move 2'],
      ['move 1', 'move 2'],
    ])
    expect(shown(replay).at(-1)).toEqual(named('far', 1, 'Synchronize')[0])
  })

  it('is Imposter at either place of a double', () => {
    const mew = mon('Mew', ['Splash'], 'Synchronize')
    const both = 'move 1, move 1'
    const { replay } = played(
      { p1: [BLISSEY, SNORLAX, mew], p2: [SNORLAX, BLISSEY, DITTO] },
      [
        [both, 'switch 3, move 1'],
        [both, 'switch 3, move 1'],
        [both, 'move 1, switch 3'],
      ],
      DOUBLES,
    )
    expect(shown(replay)).toEqual(named('far', 2, 'Imposter', 'Imposter'))
  })

  // Scene: the player's Trick meets a foe's Sticky Hold that no line showed: the log says immune
  // and names no ability.
  it('is Sticky Hold on the pop-up that Trick meets, whose line names none', () => {
    const tricky = setOf('Blissey', ['Trick'], { ability: 'Natural Cure', item: 'Leftovers' })
    const muk = mon('Muk', ['Splash'], 'Sticky Hold')
    const { replay } = played({ p1: [tricky], p2: [muk] }, [['move 1', 'move 1']])
    expect(shown(replay)).toEqual(named('far', 0, 'Sticky Hold'))
  })

  // Scene: the page jumps past the Ditto's first stay, and its second pop-up opens after the jump.
  it('is Imposter after a jump past the first stay', () => {
    const { replay } = played(DITTO_TWICE, FOE_SWAPS)
    const second = replay.blocks.findLastIndex(({ commands }) =>
      commands.some(({ command }) => command === 'SC_ABILITY_POPUP_IN'),
    )
    const before = replay.blocks.slice(0, second).flatMap(({ commands }) => commands)
    const caught = { name: 'j1', lines: [], commands: catchUp(before, NUMBERS, replay) }
    const jumped = popupsOf(replay, [caught, ...replay.blocks.slice(second)])
    expect(jumped.map(({ ability }) => ability)).toEqual([gen5Ability('Imposter')])
  })
})

const POOL: readonly (readonly [string, readonly string[], string])[] = [
  ['Ditto', ['Transform'], 'Imposter'],
  ['Landorus-Therian', ['U-turn', 'Earthquake'], 'Intimidate'],
  ['Gyarados', ['Waterfall', 'Splash'], 'Intimidate'],
  ['Ferrothorn', ['Power Whip', 'Protect'], 'Iron Barbs'],
  ['Porygon2', ['Recover', 'Tri Attack'], 'Trace'],
  ['Zapdos', ['Volt Switch', 'Roost'], 'Pressure'],
  ['Garchomp', ['Dragon Claw', 'Protect'], 'Rough Skin'],
  ['Gliscor', ['Toxic', 'Protect'], 'Poison Heal'],
  ['Mew', ['Transform', 'U-turn', 'Soft-Boiled'], 'Synchronize'],
  ['Haxorus', ['Outrage', 'Taunt'], 'Mold Breaker'],
  ['Politoed', ['Scald', 'Rest'], 'Drizzle'],
  ['Tyranitar', ['Crunch', 'Pursuit'], 'Sand Stream'],
  ['Toxicroak', ['Drain Punch', 'Sucker Punch'], 'Dry Skin'],
]

/** The abilities whose entry the game plays by itself for a lead, so none of these leads. */
const BY_THE_GAME = new Set(['Imposter', 'Trace'])

/** Six of POOL in the order `prng` gives, the two places of a double's leads without one of
 * BY_THE_GAME. */
function randomTeam(prng: PRNG): PokemonSet[] {
  const pool = [...POOL]
  prng.shuffle(pool)
  const team = pool.slice(0, 6).map(([species, moves, ability]) => mon(species, moves, ability))
  const rank = ({ ability }: PokemonSet) => (BY_THE_GAME.has(ability) ? 1 : 0)
  return team.toSorted((one, two) => rank(one) - rank(two))
}

/** One round: each player's pick in a single, the simulator's own in a double. */
function round(game: LiveGame, prng: PRNG, double: boolean) {
  if (!double) {
    playRound(game, prng)
    return
  }
  for (const side of game.battle.sides) if (!side.isChoiceDone()) side.autoChoose()
  if (game.battle.allChoicesDone()) game.battle.commitChoices()
  game.battle.sendUpdates()
}

/** The abilities that a line of the log names as its own: the effect behind it, else the ability
 * it shows. */
function abilitiesOf(line: string): number[] {
  const [, kind, , third] = line.split('|')
  const from = /\[from\] ability: ([^|]+)/.exec(line)?.[1]
  const own = kind === '-ability' ? third : /ability: ([^|]+)/.exec(line)?.[1]
  const name = from ?? own
  return name === undefined ? [] : [gen5Ability(name)]
}

/** Each pop-up of a random battle whose Pokémon holds no ability its block's lines name, the
 * battle built message by message, each build keeping the blocks before. */
function wrongPopups(seed: number) {
  const prng = new PRNG(`${String(seed)},2,3,4` as `${number},${number},${number},${number}`)
  const double = seed % 3 === 0
  const teams = { p1: randomTeam(prng), p2: randomTeam(prng) }
  const { game, request, script } = startedBattle(teams, double ? { format: DOUBLES } : {})
  const start: LiveStart = liveStart(script, request, NUMBERS, ID)
  const from = game.seen.p1.length - 1
  for (let at = 0; at < 40 && !game.battle.ended; at++) round(game, prng, double)
  let replay = buildLiveReplay(script, NUMBERS, start)
  let log = ''
  for (const seen of game.seen.p1.slice(from)) {
    if (seen.log === log) continue
    log = seen.log
    const next = buildLiveReplay(buildBattleScript(log, 'p1'), NUMBERS, start)
    newBlocks(replay.blocks, next.blocks)
    replay = next
  }
  const lines = log.split('\n')
  const popups = popupsOf(replay)
  const wrong = popups.filter(
    ({ ability, lines: shows }) =>
      !shows.flatMap((at) => abilitiesOf(lines[at] ?? '')).includes(ability ?? NaN),
  )
  return { count: popups.length, wrong: wrong.map((popup) => ({ seed, ...popup })) }
}

describe('the pop-ups of 20 random battles', () => {
  it('each hold the ability their line names', { timeout: 120_000 }, () => {
    const battles = Array.from({ length: 20 }, (_, at) => wrongPopups(at + 1))
    expect(battles.reduce((sum, { count }) => sum + count, 0)).toBeGreaterThan(100)
    expect(battles.flatMap(({ wrong }) => wrong)).toEqual([])
  })
})
