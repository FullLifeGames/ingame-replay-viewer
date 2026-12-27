// The jump to a turn where a turn begins with something running that no test replay holds there
// (#223, plan section 5): each battle is played by @pkmn/sim, and the model client after the jump
// equals the one after the whole replay at every turn.
import type { PRNG } from '@pkmn/sim'
import { describe, expect, it } from 'vitest'

import { buildBattleScript } from '../../script/build.ts'
import type { ServerCommand } from '../server-cmd.ts'
import { buildLiveReplay, liveStart } from './live-replay.ts'
import { setOf, startedBattle } from './live-testing.ts'
import { trueLog } from '../../live/true-log.ts'
import { truthOf, truthOver } from '../../live/truth.ts'
import { blockTurns } from './block-turns.ts'
import { type Draw, drawnBattle } from './drawn-testing.ts'
import { battleConstant } from './effect-scene.ts'
import type { ClientModel } from './jump-client-testing.ts'
import { JUMP_RULES } from './jump-commands.ts'
import { caughtUp, jumped, type Turned, turnedOf, turnsIn, whole } from './jump-testing.ts'
import { REPLAY_NUMBERS as NUMBERS } from './replay.fixtures.ts'

const constant = (name: string) => battleConstant({ numbers: NUMBERS }, name)

/** Doubles whose moves leave something behind for the next turn, on Pokémon that last. */
const DRAW: Draw = {
  near: ['Dragonite', 'Blissey', 'Mew', 'Clefable'],
  far: ['Garchomp', 'Slowbro', 'Umbreon', 'Metagross'],
  pool: [
    ...['Fly', 'Dig', 'Sky Drop', 'Substitute', 'Substitute', 'Trick Room', 'Encore', 'Taunt'],
    ...['Ally Switch', 'Ally Switch', 'Baton Pass', 'U-turn', 'Roar', 'Rain Dance', 'Sunny Day'],
    ...['Torment', 'Torment', 'Imprison', 'Imprison', 'Charm', 'Icy Wind', 'Heal Bell', 'Toxic'],
    ...['Will-O-Wisp', 'Fire Blast', 'Worry Seed', 'Skill Swap', 'Recover', 'Swords Dance'],
    ...['Explosion', 'Earthquake', 'Surf', 'Knock Off', 'Leech Seed', 'Mean Look', 'Perish Song'],
    ...['Aromatherapy'],
  ],
  rounds: 14,
  rest: (prng: PRNG, at: number) => ({
    ability: ['Pressure', 'Flash Fire', 'Natural Cure', 'Trace'][at] ?? '',
    item: prng.sample(['Leftovers', 'Sitrus Berry', 'White Herb', 'Red Card']),
    evs: { hp: 252, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
  }),
}

const SEEDS = Array.from({ length: 24 }, (_, i) => i + 1)
const drawn = (seed: number, draw: Draw) =>
  turnedOf(buildBattleScript(drawnBattle(seed, draw, () => undefined).log))
const BATTLES = SEEDS.map((seed) => drawn(seed, DRAW))
/** One where Sky Drop alone puts a Pokémon out of sight. */
const SKY_DROPS = drawn(1, { ...DRAW, pool: ['Sky Drop', 'Recover', 'Charm', 'Swords Dance'] })

/** Battles whose Pokémon turn into one another, stand with the copy, leave and pass it on (#262). */
const TRANSFORMS = [1, 2, 3, 4].map((seed) =>
  drawn(seed, {
    ...DRAW,
    pool: ['Transform', 'Transform', 'Swords Dance', 'Baton Pass', 'Recover', 'Charm', 'U-turn'],
  }),
)

const splash = (species: string) => setOf(species, ['Splash'], { ability: 'Pressure' })

/** A live single, as the player sees it: Zoroark comes in as Dragonite, stands disguised as turn 3
 * begins, and loses the disguise to a Tackle in turn 3. */
function disguised(): Turned {
  const zoroark = setOf('Zoroark', ['Splash'], { ability: 'Illusion', gender: 'M' })
  const { game, live, request } = startedBattle({
    p1: [splash('Skarmory'), zoroark, splash('Dragonite')],
    p2: [setOf('Tyranitar', ['Splash', 'Tackle'], { ability: 'Pressure' })],
  })
  const from = game.seen.p1.length
  for (const [near, far] of [
    ['switch 2', 'move 1'],
    ['switch 2', 'move 1'],
    ['switch 2', 'move 1'],
    ['move 1', 'move 2'],
    ['move 1', 'move 1'],
  ] as const) {
    game.battle.choose('p1', near)
    game.battle.choose('p2', far)
    game.battle.sendUpdates()
  }
  const truth = truthOver(truthOf(live), game.seen.p1.slice(from))
  const scriptOf = (log: string) => buildBattleScript(trueLog(truth, log).log, 'p1')
  const { log } = game.live.p1
  const start = liveStart(scriptOf(live.log), request, NUMBERS, 'battle-gen5customgame-1')
  const replay = buildLiveReplay(scriptOf(log), NUMBERS, start, trueLog(truth, log).poses)
  return { replay, turns: blockTurns(scriptOf(log), replay.blocks) }
}
const DISGUISED = disguised()

/** What a turn can begin with, by the whole replay's client and the commands before it. */
type State = ReturnType<ClientModel['state']>
const SCENES: Readonly<
  Record<string, (state: State, before: readonly ServerCommand[]) => boolean>
> = {
  'a place that a faint left empty': ({ sprites }) =>
    [0, 1, 2, 3].some((pos) => sprites[pos] === undefined),
  'a Pokémon out of sight': ({ sprites }) => sprites.some((one) => one?.hidden),
  'a doll': ({ sprites }) => sprites.some((one) => one?.doll),
  'Trick Room': ({ field }) => field[NUMBERS.effects.fieldEffects.trickRoom.effect] !== undefined,
  'a disguise': ({ sprites }) => sprites.some((one) => one && one.look !== one.mon),
  Encore: ({ mons }) => mons.some((mon) => mon.conditions[constant('CONDITION_ENCORE')]),
  Taunt: ({ mons }) => mons.some((mon) => mon.conditions[constant('CONDITION_TAUNT')]),
  weather: ({ weather }) => weather.turns > 0,
  'a weather over': (_, before) => before.some(({ command }) => command === 'SC_WEATHER_END'),
  'a copied picture': ({ mons, sprites }) =>
    mons.some(({ id, transformed }) => transformed && sprites.some((one) => one?.mon === id)),
  'a copy that is over': ({ mons }, before) =>
    before.some(({ command, args: [id] }) => {
      const mon = mons.find((one) => one.id === id)
      return command === 'SC_TRANSFORM' && mon?.transformed === false
    }),
  'an Ally Switch': (_, before) => before.some(({ command }) => command === 'SC_SWAP_POS'),
  'a Baton Pass': (_, before) => before.some(({ command }) => command === 'SC_OP_BATON_PASS'),
}

/** The battles take 3 s alone; the limit stands far above them for a check under load. */
const LIMIT = 60_000

const commandsBefore = ({ replay, turns }: Turned, turn: number) =>
  replay.blocks.filter((_, i) => (turns[i] ?? 1) < turn).flatMap(({ commands }) => commands)

/** Each turn of each battle. */
const arrivals = () =>
  [...BATTLES, SKY_DROPS, DISGUISED, ...TRANSFORMS].flatMap((battle) =>
    turnsIn(battle).map((turn) => ({ battle, turn })),
  )

/** Where the catch-up ends without the commands of `name`: the client's state, or why it stops. */
function endsWithout(battle: Turned, turn: number, name: string): string {
  const left = caughtUp(battle, turn).filter(({ command }) => command !== name)
  try {
    return JSON.stringify(jumped(battle, turn, left).state())
  } catch (error) {
    return String(error)
  }
}

describe('a jump into battles of @pkmn/sim', () => {
  it('starts each turn as the whole replay reaches it, in every scene', { timeout: LIMIT }, () => {
    const met = new Set<string>()
    for (const { battle, turn } of arrivals()) {
      const state = whole(battle, turn).state()
      const at = `battle ${String(BATTLES.indexOf(battle) + 1)}, turn ${String(turn)}`
      expect(jumped(battle, turn).state(), at).toEqual(state)
      const before = commandsBefore(battle, turn)
      for (const [name, is] of Object.entries(SCENES)) if (is(state, before)) met.add(name)
      const [near, far] = [
        [1, 2],
        [0, 3],
      ].map((side) => side.some((p) => state.sprites[p]?.hidden))
      if (battle === SKY_DROPS && near && far) met.add('one held by Sky Drop')
    }
    expect([...met].toSorted()).toEqual([...Object.keys(SCENES), 'one held by Sky Drop'].toSorted())
  })

  // The model is not blind: a catch-up without the commands of one name ends elsewhere, or takes a
  // sprite where none stands, at some turn of these battles.
  it('needs each kind of command that it keeps', { timeout: LIMIT }, () => {
    const names = new Set<string>()
    const missed = new Set<string>()
    for (const { battle, turn } of arrivals()) {
      const commands = caughtUp(battle, turn)
      const wanted = JSON.stringify(whole(battle, turn).state())
      for (const { command } of commands) names.add(command)
      const open = [...names].filter((name) => !missed.has(name))
      for (const name of open.filter((one) => endsWithout(battle, turn, one) !== wanted)) {
        missed.add(name)
      }
    }
    // Trace sends the ability twice, on the screen and silently, so jump.test.ts holds each alone.
    const twice = ['SC_CHANGE_ABILITY', 'SC_OP_CHANGE_ABILITY']
    expect([...names].filter((name) => !missed.has(name)).toSorted()).toEqual(twice)
    // Live play alone shows a foe's moves (shown-moves.ts), a doll that is gone leaves nothing, and
    // a weather's end goes out as the start of none.
    const never = ['SC_OP_UPDATE_MOVE', 'SC_SUBSTITUTE_DELETE', 'SC_WEATHER_END']
    const unsent = [...JUMP_RULES].filter(
      ([name, rule]) => (rule === 'keep' || rule === 'place') && !names.has(name),
    )
    expect(unsent.map(([name]) => name).toSorted()).toEqual(never)
  })
})
