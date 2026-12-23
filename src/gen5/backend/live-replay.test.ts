import type { Protocol } from '@pkmn/protocol'
import { PRNG } from '@pkmn/sim'
import { describe, expect, it } from 'vitest'

import type { LiveBattle } from '../../live/battle'
import { buildBattleScript } from '../../script/build'
import { scaleHp } from '../../script/hp-scale'
import type { Player, Side } from '../../script/types'
import { backgroundOf, KIND_PLACES, PLACES } from '../background'
import { buildLiveReplay, type LiveStart, liveStart, newBlocks } from './live-replay'
import {
  firstRound,
  LIVE_TEAMS,
  type LiveGame,
  playRound,
  setOf,
  startedBattle,
} from './live-testing'
import { writeScript } from './moves'
import { baseSpecie, gen5Ability } from './names'
import type { Gen5Block } from './replay'
import { REPLAY_NUMBERS as NUMBERS } from './replay.fixtures'
import { clientOf, monIdOf } from './slots'
import { refusalOf } from './live-refusal'

// Every number of the game is invented (replay.fixtures.ts). The battles run in @pkmn/sim, each
// seen by both players: the near side is the one whose connection the messages reach.

/** The battle room's ID, which picks the background. */
const ID = 'battle-gen5customgame-1'
const PLAYERS: readonly Player[] = ['p1', 'p2']
const other = (player: Player): Player => (player === 'p1' ? 'p2' : 'p1')

/** The start of `player`'s view of `game` at its open request for a move. */
function startOf(game: LiveGame, player: Player): LiveStart {
  const { log, request } = game.live[player]
  if (request?.requestType !== 'move') throw new Error(`${player} has no move to pick`)
  return liveStart(buildBattleScript(log, player), request, NUMBERS, ID)
}

/** The mon ID of the Pokémon in party slot `slot` of `side`. */
const monIdAt = (side: Side, slot: number) =>
  monIdOf(NUMBERS.battle.monIds, clientOf(NUMBERS.battle.single, side), slot)

// Scene: the player's Starmie takes the foe's Pursuit and shows its real HP, such as 120 of 262
// lost; the foe's Tyranitar takes Hidden Power Fire and shows its share of 100, as before
// (live-hp a).
describe('the live replay', () => {
  const { game, start, replay, drop } = firstRound(NUMBERS)

  it('plays the player’s HP on its real scale', () => {
    const near = drop('near', ({ hp }) => hp)
    expect(near.sent).toBe(near.due)
    expect(game.live.p1.request?.side?.pokemon[0]?.condition).not.toMatch(/\/100$/)
    const far = drop('far', (hp) => scaleHp(hp))
    expect(far.sent).toBe(far.due)
  })

  it('says that the near box shows its HP numbers (#221)', () => {
    expect(replay.hpNumbers).toBe('shown')
  })

  it('writes the player’s Pokémon with their real maximum HP, the foe’s with 100', () => {
    const shown = start.teams.parties.near.length
    expect(replay.parties.player.map(({ maxHp }) => maxHp)).toEqual(
      game.live.p1.request?.side?.pokemon.slice(0, shown).map(({ maxhp }) => maxhp),
    )
    expect(new Set(replay.parties.opponent.map(({ hp, maxHp }) => [hp, maxHp].join()))).toEqual(
      new Set(['100,100']),
    )
  })
})

// Scene: a live Gen 5 OU battle and a live double open in Black 2, each on a place of its kind of
// format by the battle room's ID (#222).
describe.each([
  { format: 'gen5ou', tier: '[Gen 5] OU', kind: 'ou' },
  { format: 'gen5doublesou', tier: '[Gen 5] Doubles OU', kind: 'doubles' },
] as const)('the background of a live $format battle', ({ format, tier, kind }) => {
  it('follows the format Showdown names and the room’s ID', () => {
    const { script, request } = startedBattle(LIVE_TEAMS, { format })
    expect(script.format).toBe(tier)
    const room = `battle-${format}-2`
    const start = liveStart(script, request, NUMBERS, room)
    const { background } = buildLiveReplay(script, NUMBERS, start)
    const places: readonly string[] = KIND_PLACES[kind]
    const looks = PLACES.filter(([first]) => places.includes(first)).flat()
    expect(looks).toContain(background)
    expect(background).toBe(backgroundOf({ format: tier }, room))
  })
})

/** What a view of a battle gave: each build that broke the blocks played, the parties of each
 * build, and the blocks played. */
interface Followed {
  breaks: string[]
  parties: Set<string>
  blocks: readonly Gen5Block[]
}

/** The base species of each side in the game's party order after `log`'s last event. */
function gameOrders(start: LiveStart, log: string, near: Player): Record<Side, string[]> {
  const { orders } = writeScript(buildBattleScript(log, near), NUMBERS, start.parties)
  const sideOf = (side: Side) => {
    const party = start.teams.parties[side]
    const ids = orders.at(-1)?.[side] ?? party.map((_, slot) => monIdAt(side, slot))
    return ids.map((id) => {
      const slot = party.findIndex((_, at) => monIdAt(side, at) === id)
      return baseSpecie(party[slot]?.species ?? '?').name
    })
  }
  return { near: sideOf('near'), far: sideOf('far') }
}

/** The base species in a request's order. */
const requestOrder = (request: Protocol.Request | undefined) =>
  (request?.side?.pokemon ?? []).map(({ speciesForme }) => baseSpecie(speciesForme).name)

/** Each side of each view of `game` whose party order in the game differs from the order its
 * player's request lists. */
function orderBreaks(game: LiveGame, starts: Record<Player, LiveStart>, round: number): string[] {
  return PLAYERS.flatMap((near) => {
    const held = gameOrders(starts[near], game.live[near].log, near)
    return (['near', 'far'] as const).flatMap((side) => {
      const want = requestOrder(game.live[side === 'near' ? near : other(near)].request)
      if (want.length === 0 || held[side].join() === want.join()) return []
      return [`${near}, ${side}, round ${String(round)}: ${held[side].join()} for ${want.join()}`]
    })
  })
}

/** Each view's build after each message whose log changed, as the page builds it. */
function followView(views: readonly LiveBattle[], start: LiveStart, near: Player): Followed {
  const followed: Followed = { breaks: [], parties: new Set(), blocks: [] }
  let log = ''
  views.forEach((view, at) => {
    if (view.log === log) return
    log = view.log
    try {
      const replay = buildLiveReplay(buildBattleScript(log, near), NUMBERS, start)
      followed.blocks = [...followed.blocks, ...newBlocks(followed.blocks, replay.blocks)]
      followed.parties.add(JSON.stringify(replay.parties))
    } catch (error) {
      followed.breaks.push(`${near} at message ${String(at)}: ${(error as Error).message}`)
    }
  })
  return followed
}

/** A seeded battle of LIVE_TEAMS played to its end, each view followed from its first move
 * request; `echo` repeats each player's own `|player|` line in its log after the second round. */
function followBattle(seed: string, echo: boolean) {
  const { game } = startedBattle(LIVE_TEAMS)
  const starts = { p1: startOf(game, 'p1'), p2: startOf(game, 'p2') }
  const from = { p1: game.seen.p1.length - 1, p2: game.seen.p2.length - 1 }
  const prng = new PRNG(seed as `${number},${number},${number},${number}`)
  const orders: string[] = []
  for (let round = 1; round <= 300 && !game.battle.ended; round++) {
    if (echo && round === 3) for (const player of PLAYERS) game.echoPlayer(player)
    playRound(game, prng)
    if (!echo) orders.push(...orderBreaks(game, starts, round))
  }
  const views = PLAYERS.map((near) => ({
    near,
    log: game.live[near].log,
    ...followView(game.seen[near].slice(from[near]), starts[near], near),
  }))
  return { ended: game.battle.ended, orders, views }
}

// Two seeded battles of LIVE_TEAMS to their end, each seen by both players, and the second seed
// once more with each player's `|player|` line repeated mid-battle (#178, R40): three battles, six
// views, seeds 11,12,13,14 and 21,22,23,24, about 30 rounds each. The orders are checked on the
// first two; the third plays the same battle. Built once, outside the specs' time limit.
const BATTLES = [
  { seed: '11,12,13,14', echo: false },
  { seed: '21,22,23,24', echo: false },
  { seed: '21,22,23,24', echo: true },
].map((battle) => ({ ...battle, ...followBattle(battle.seed, battle.echo) }))

describe.each(BATTLES)('the simulated battle of seed $seed, echo $echo', (battle) => {
  it('ends', () => {
    expect(battle.ended).toBe(true)
  })

  it('keeps the blocks of every earlier part', () => {
    expect(battle.views.flatMap(({ breaks }) => breaks)).toEqual([])
    for (const view of battle.views) expect(view.parties.size).toBe(1)
  })

  it('holds the player’s party in the request’s order, and the foe’s in the foe’s', () => {
    expect(battle.orders).toEqual([])
  })
})

describe('a log that repeats a player’s line', () => {
  it('plays the same blocks as the log without it', () => {
    const [, plain, echoed] = BATTLES
    const blocksOf = (battle: (typeof BATTLES)[number] | undefined, near: number) =>
      battle?.views[near]?.blocks.map(({ commands }) => commands)
    for (const near of [0, 1]) expect(blocksOf(echoed, near)).toEqual(blocksOf(plain, near))
    for (const { near, log } of echoed?.views ?? []) {
      const own = log.split('\n').filter((line) => line.startsWith(`|player|${near}|`))
      expect(own).toHaveLength(2)
    }
  })
})

/** Blocks named b1… with the commands `bytes` and the lines from 10 on. */
const blocksOf = (...bytes: readonly number[]): Gen5Block[] =>
  bytes.map((byte, at) => ({
    name: `b${String(at + 1)}`,
    lines: [10 + 2 * at, 11 + 2 * at],
    commands: [{ command: 'SC_OP_SUBTRACT_HP', args: [1, byte] }],
  }))

// Scene: a later part of the log changes what an earlier block played; the game played it
// already, so the page must stop by name (criterion 3).
// Scene: the foe's Landorus-Therian comes in after turn 1 and shows Intimidate. It held no ability
// since Team Preview, and the game's pop-up draws the ability its Pokémon holds.
describe('a far member that shows its ability after the start', () => {
  it('holds it from its first pop-up on', () => {
    const { game, request, script } = startedBattle({
      p1: [setOf('Starmie', ['Surf'], { ability: 'Natural Cure' })],
      p2: [
        setOf('Tyranitar', ['Crunch'], { ability: 'Sand Stream' }),
        setOf('Landorus-Therian', ['Earthquake'], { ability: 'Intimidate' }),
      ],
    })
    const start = liveStart(script, request, NUMBERS, ID)
    expect(start.teams.parties.far.map(({ ability }) => ability)).toEqual([
      'Sand Stream',
      undefined,
    ])
    const before = buildLiveReplay(script, NUMBERS, start).blocks
    game.battle.choose('p1', 'move 1')
    game.battle.choose('p2', 'switch 2')
    game.battle.sendUpdates()
    const { blocks } = buildLiveReplay(buildBattleScript(game.live.p1.log, 'p1'), NUMBERS, start)
    expect(newBlocks(before, blocks).length).toBeGreaterThan(0)
    const commands = blocks.flatMap((block) => block.commands)
    const landorus = monIdAt('far', 1)
    const popup = commands.findIndex(
      ({ command, args }) => command === 'SC_ABILITY_POPUP_IN' && args[0] === landorus,
    )
    const change = { command: 'SC_OP_CHANGE_ABILITY', args: [landorus, gen5Ability('Intimidate')] }
    expect(commands[popup - 1]).toEqual(change)
    expect(commands.filter(({ command }) => command === change.command)).toEqual([change])
  })
})

// Scene: the player's Chansey touches the foe's Ampharos until its Static, which the log has not
// shown before, answers.
describe('a far lead whose Static shows by the status it gives', () => {
  it('holds the ability before its pop-up opens', () => {
    const { game, request, script } = startedBattle({
      p1: [setOf('Chansey', ['Pound'], { ability: 'Natural Cure' })],
      p2: [setOf('Ampharos', ['Splash'], { ability: 'Static' })],
    })
    const start = liveStart(script, request, NUMBERS, ID)
    expect(start.teams.parties.far.map(({ ability }) => ability)).toEqual([undefined])
    for (let round = 1; round <= 20 && !game.live.p1.log.includes('ability: Static'); round++) {
      for (const player of PLAYERS) game.battle.choose(player, 'move 1')
      game.battle.sendUpdates()
    }
    const { blocks } = buildLiveReplay(buildBattleScript(game.live.p1.log, 'p1'), NUMBERS, start)
    const commands = blocks.flatMap((block) => block.commands)
    const ampharos = monIdAt('far', 0)
    const popup = commands.findIndex(({ command }) => command === 'SC_ABILITY_POPUP_IN')
    expect(commands.slice(popup - 1, popup + 2)).toEqual([
      { command: 'SC_OP_CHANGE_ABILITY', args: [ampharos, gen5Ability('Static')] },
      { command: 'SC_ABILITY_POPUP_IN', args: [ampharos] },
      expect.objectContaining({ command: 'SC_OP_SET_CONDITION' }),
    ])
  })
})

describe('newBlocks', () => {
  it('gives the blocks past the ones played', () => {
    expect(newBlocks(blocksOf(1, 2), blocksOf(1, 2, 3))).toEqual(blocksOf(1, 2, 3).slice(2))
    expect(newBlocks([], blocksOf(1))).toEqual(blocksOf(1))
  })

  it('stops by name when an earlier block changes', () => {
    expect(() => newBlocks(blocksOf(1, 2), blocksOf(1, 5, 3))).toThrow(
      /block b2 \(log lines 13, 14\)/,
    )
    const printed = blocksOf(1, 2).map((block) => ({ ...block, print: 'Bob forfeited.' }))
    expect(() => newBlocks(printed, blocksOf(1, 2))).toThrow(/block b1 \(log lines 11, 12\)/)
  })

  it('stops by name when the build holds fewer blocks than were played', () => {
    expect(() => newBlocks(blocksOf(1, 2), blocksOf(1))).toThrow(/block b2 \(log lines 13, 14\)/)
  })
})

// Scene: a friend challenges the player to a battle Black 2 cannot follow live (D12).
describe('liveStart', () => {
  const pair = (format: string) =>
    startedBattle(
      {
        p1: [setOf('Starmie', ['Surf']), setOf('Jirachi', ['Iron Head'])],
        p2: [setOf('Tyranitar', ['Crunch']), setOf('Ferrothorn', ['Gyro Ball'])],
      },
      { format },
    )

  it('refuses a battle with no Team Preview', () => {
    const { script, request } = pair('gen5customgame@@@!Team Preview')
    expect(refusalOf(() => liveStart(script, request, NUMBERS, ID))).toEqual({ kind: 'preview' })
  })

  // Scene: the foe leads with its third and its first Pokémon.
  it("starts a double with the foe's two leads first, the left one before the right", () => {
    const splash = (species: string) => setOf(species, ['Splash'], { ability: 'Pressure' })
    const teams = {
      p1: ['Starmie', 'Jirachi', 'Mew'].map(splash),
      p2: ['Tyranitar', 'Ferrothorn', 'Blissey', 'Snorlax'].map(splash),
    }
    const leads = { p1: 2, p2: 3 }
    const { script, request } = startedBattle(teams, { format: 'gen5doublescustomgame', leads })
    const start = liveStart(script, request, NUMBERS, ID)
    const namesOf = (side: 'near' | 'far') => start.teams.parties[side].map(({ name }) => name)
    expect(namesOf('near')).toEqual(['Jirachi', 'Starmie', 'Mew'])
    expect(namesOf('far')).toEqual(['Blissey', 'Tyranitar', 'Ferrothorn', 'Snorlax'])
    expect(start.parties.order.far.slice(0, 2)).toEqual(
      ['Blissey', 'Tyranitar'].map((name) =>
        script.teams.far.findIndex(({ species }) => species === name),
      ),
    )
    expect(buildLiveReplay(script, NUMBERS, start).style).toBe('double')
  })

  it('refuses a battle of another generation', () => {
    const { script, request } = pair('gen5customgame')
    const gen4 = { ...script, gen: 4 }
    expect(refusalOf(() => liveStart(gen4, request, NUMBERS, ID))).toEqual({ kind: 'gen', gen: 4 })
  })

  // Scene: the player presses Join at turn 3; the page would fix the start on turn 3's HP and
  // play every block from turn 1 (D5).
  it('refuses a battle first met after turn 1', () => {
    const splash = (species: string) => setOf(species, ['Splash'])
    const teams = { p1: [splash('Starmie')], p2: [splash('Tyranitar')] }
    const { game } = startedBattle(teams, { format: 'gen5customgame' })
    for (const turn of [2, 3]) {
      for (const player of PLAYERS) game.battle.choose(player, 'move 1')
      game.battle.sendUpdates()
      expect(game.live.p1.log).toContain(`|turn|${String(turn)}\n`)
    }
    const { log, request } = game.live.p1
    if (request?.requestType !== 'move') throw new Error('p1 has no move to pick')
    const script = buildBattleScript(log, 'p1')
    expect(refusalOf(() => liveStart(script, request, NUMBERS, ID))).toEqual({
      kind: 'turn',
      turn: 3,
    })
  })

  it('names the members whose order it cannot place', () => {
    const { script, request } = pair('gen5customgame')
    const teams = { ...script.teams, near: script.teams.near.slice(1) }
    expect(() => liveStart({ ...script, teams }, request, NUMBERS, ID)).toThrow(/Starmie/)
  })
})
