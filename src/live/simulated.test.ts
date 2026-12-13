// Battles of @pkmn/sim, Showdown's simulator, inside this process: no server and no connection.
import { Battle, Dex, extractChannelMessages, PRNG } from '@pkmn/sim'
import type { ID, Pokemon, PokemonSet } from '@pkmn/sim'
import { describe, expect, it } from 'vitest'

import { buildBattleScript } from '../script/build'
import type { Player } from '../script/types'
import { answerTo } from './answer'
import type { PlayerPick } from './answer'
import { NO_BATTLE, receive } from './battle'
import type { LiveBattle } from './battle'
import { isStart, textsOf } from './testing'
import { trueLog } from './true-log'
import { truthAfter, truthOf } from './truth'
import type { Truth } from './truth'

const PLAYERS: readonly Player[] = ['p1', 'p2']
const NAMES: Readonly<Record<Player, string>> = { p1: 'Alice', p2: 'Bob' }
const FORMAT = 'gen5customgame'
const NO_PREVIEW = `${FORMAT}@@@!Team Preview`

/** How many battles each team of truth.ts's scenes plays whole. */
const SEEDS = 20

const SIX = Array.from({ length: 6 }, (_, slot) => slot)
const MOVES = SIX.slice(0, 4).map((slot): PlayerPick => ({ kind: 'move', slot }))
const OTHERS = SIX.flatMap((slot): PlayerPick[] => [
  { kind: 'switch', slot },
  { kind: 'lead', slot },
])

const gen5 = Dex.forGen(5)
const SPECIES = gen5.species
  .all()
  .filter(({ isNonstandard, nfe, forme }) => !isNonstandard && !nfe && forme === '')

/** A team member without items, so that its moves decide the battle. */
function setOf(name: string, ability: string, moves: readonly string[]): PokemonSet {
  const stats = { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 }
  const ivs = { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 }
  const set = { name, species: name, ability, moves: [...moves], item: '', nature: 'Hardy' }
  return { ...set, gender: '', evs: stats, ivs, level: 100 }
}

/**
 * Six different species with moves each can learn, three of four of them doing damage. Without the
 * truth of truth.ts the battle script refuses two alike that the log names the same way
 * (AlikeRefusal, #171).
 */
function teamFrom(prng: PRNG): PokemonSet[] {
  const drawn = new Set<(typeof SPECIES)[number]>()
  while (drawn.size < SIX.length) drawn.add(prng.sample(SPECIES))
  return [...drawn].map(({ id, name, abilities }) => {
    const pool = [...gen5.species.getMovePool(id)].map((move) => gen5.moves.get(move))
    prng.shuffle(pool)
    const hits = pool.filter(({ category }) => category !== 'Status').slice(0, 3)
    const others = pool.filter((move) => !hits.includes(move)).slice(0, 1)
    return setOf(
      name,
      abilities[0],
      [...hits, ...others].map((move) => move.name),
    )
  })
}

/** A simulated battle with what each player's connection receives. */
class Simulated {
  readonly live: Record<Player, LiveBattle> = { p1: NO_BATTLE, p2: NO_BATTLE }
  /** The first player's battle after each message, oldest first. */
  readonly seen: LiveBattle[] = []
  readonly battle: Battle
  private requests = 0

  constructor(format: string, teams: Readonly<Record<Player, PokemonSet[]>>) {
    const send = (type: string, data: string | string[]) => {
      this.send(type, [data].flat().join('\n'))
    }
    this.battle = new Battle({ formatid: format as ID, seed: '1,2,3,4', send })
    for (const player of PLAYERS) {
      this.battle.setPlayer(player, { name: NAMES[player], team: teams[player] })
    }
    this.battle.sendUpdates()
  }

  /** Passes a message on as Showdown's server does, which numbers the requests. */
  private send(type: string, text: string) {
    if (type === 'update') {
      const messages = extractChannelMessages(text, [1, 2])
      this.receive('p1', messages[1].join('\n'))
      this.receive('p2', messages[2].join('\n'))
    }
    if (type === 'sideupdate') {
      const player = text.startsWith('p1') ? 'p1' : 'p2'
      const line = text
        .slice('p1\n'.length)
        .replace(/^(\|request\|\{.*)\}$/, (_, start: string) => {
          this.requests += 1
          return `${start},"rqid":${String(this.requests)}}`
        })
      this.receive(player, line)
    }
  }

  private receive(player: Player, text: string) {
    this.live[player] = receive(this.live[player], text)
    if (player === 'p1') this.seen.push(this.live.p1)
  }

  /** The player's answer to the open request: what `pick` gives, without sending it. */
  answer(player: Player, pick: PlayerPick) {
    const { request } = this.live[player]
    if (request === undefined) throw new Error(`no request is open for ${player}`)
    return answerTo(request, pick)
  }

  /** Sends a choice for the open request; whether the simulator takes it. */
  choose(player: Player, choice: string): boolean {
    const [text = '', id] = choice.split('|')
    expect(id).toBe(String(this.live[player].request?.rqid))
    return this.battle.choose(player, text)
  }
}

/** Answers the player's open request, most often with a move. */
function decide(game: Simulated, player: Player, prng: PRNG) {
  const type = game.live[player].request?.requestType
  if (type === undefined || type === 'wait') return
  const choicesOf = (picks: readonly PlayerPick[]) =>
    picks.flatMap((pick) => {
      const answer = game.answer(player, pick)
      return 'choice' in answer ? [answer.choice] : []
    })
  const moves = choicesOf(MOVES)
  const others = choicesOf(OTHERS)
  const pool = others.length === 0 || (moves.length > 0 && prng.randomChance(4, 5)) ? moves : others
  if (game.choose(player, prng.sample(pool))) return
  // A Pokémon that only may be trapped: the new request says that it is.
  expect(game.live[player].error).toMatch(/^\[Unavailable choice\]/)
  decide(game, player, prng)
}

describe.each([
  { near: 'p1', format: FORMAT, seed: '1,1,1,1' },
  { near: 'p2', format: FORMAT, seed: '2,2,2,2' },
  { near: 'p1', format: NO_PREVIEW, seed: '3,3,3,3' },
  { near: 'p2', format: NO_PREVIEW, seed: '4,4,4,4' },
] as const)('a simulated battle of $near in $format', ({ near, format, seed }) => {
  it(
    'runs through each request, and no part changes the events before it',
    { timeout: 60_000 },
    () => {
      const prng = new PRNG(seed)
      const game = new Simulated(format, { p1: teamFrom(prng), p2: teamFrom(prng) })
      const requests = new Set<string | undefined>()
      let before: readonly string[] = []
      while (!game.battle.ended) {
        requests.add(game.live[near].request?.requestType)
        for (const player of PLAYERS) decide(game, player, prng)
        game.battle.sendUpdates()
        const { log, player } = game.live[near]
        const { events } = buildBattleScript(log, player)
        const now = textsOf(events)
        expect(isStart(before, now)).toBe(true)
        expect(events).toContainEqual(expect.objectContaining({ side: 'near', name: NAMES[near] }))
        before = now
      }
      expect(game.live[near].request).toBeUndefined()
      const preview = format === FORMAT ? ['team'] : []
      expect([...requests].sort()).toEqual(['move', 'switch', ...preview, 'wait'])
    },
  )
})

/** Which of its Pokémon the simulator sends in on the first player's side from now on, by their
 * place in the party, the one in place first. */
function sentIn({ battle }: Simulated): number[] {
  const [side] = battle.sides
  const party = [...side.pokemon]
  const sent = side.active.map((pokemon) => party.indexOf(pokemon))
  const add = battle.add.bind(battle)
  battle.add = (...parts) => {
    const [kind, pokemon, details] = parts
    // The simulator adds the line whole first, its details a function, then once per player.
    const whole = typeof details === 'function' && (kind === 'switch' || kind === 'drag')
    const who = whole ? party.indexOf(pokemon as Pokemon) : -1
    if (who !== -1) sent.push(who)
    add(...parts)
  }
  return sent
}

/** The battle of `p1` against a drawn team, played whole by the seed `n`, with the truth after each
 * message and the simulator's word on who came in. */
function playedWhole(n: number, teamOf: (prng: PRNG) => PokemonSet[]) {
  const prng = new PRNG(`${String(n)},1,1,1` as `${number},${number},${number},${number}`)
  const game = new Simulated(FORMAT, { p1: teamOf(prng), p2: teamFrom(prng) })
  for (const player of PLAYERS) game.battle.choose(player, 'team 1')
  game.battle.sendUpdates()
  let truth = truthOf(game.live.p1)
  let heard = game.seen.length
  let waits = 0
  const sent = sentIn(game)
  while (!game.battle.ended) {
    for (const player of PLAYERS) decide(game, player, prng)
    game.battle.sendUpdates()
    for (const battle of game.seen.slice(heard)) {
      const now = truthAfter(truth, battle)
      if (now === undefined) waits += 1
      truth = now ?? truth
    }
    heard = game.seen.length
  }
  return { log: game.live.p1.log, truth, sent, waits }
}

/** The idents of the near send-ins in the battle script of the true log. */
function scripted(truth: Truth, log: string): (string | undefined)[] {
  const { events, teams } = buildBattleScript(trueLog(truth, log).log, 'p1')
  return events.flatMap((event) =>
    event.kind === 'switchIn' && event.who.side === 'near'
      ? [teams.near[event.who.index]?.name]
      : [],
  )
}

// Scene: the log names two alike by one name and a disguised Zoroark by another's. The simulator
// knows which of its Pokémon stands in place.
describe.each([
  {
    // The player's team without the Species Clause, as a custom game allows it.
    team: 'two alike',
    teamOf: (prng: PRNG) => {
      const [first, second, third, fourth, ...rest] = teamFrom(prng)
      if (!first || !second || !third || !fourth) throw new Error('the team is short')
      const other = { ...first, moves: third.moves, evs: { ...first.evs, hp: 252 } }
      return [second, first, other, fourth, ...rest]
    },
  },
  {
    team: 'a Zoroark',
    teamOf: (prng: PRNG) => {
      const zoroark = setOf('Zoroark', 'illusion', ['nightdaze', 'uturn', 'darkpulse', 'splash'])
      const [lead, , ...rest] = teamFrom(prng).filter(({ species }) => species !== 'Zoroark')
      return lead ? [lead, zoroark, ...rest] : []
    },
  },
])('a whole battle of a team with $team', ({ teamOf }) => {
  it('names each Pokémon the simulator sends in', { timeout: 60_000 }, () => {
    let waited = 0
    for (let n = 1; n <= SEEDS; n += 1) {
      const { log, truth, sent, waits } = playedWhole(n, teamOf)
      expect({ n, sendIns: truth.sendIns }).toEqual({ n, sendIns: sent })
      expect(scripted(truth, log)).toEqual(sent.map((who) => truth.members[who]?.ident))
      waited += waits
    }
    expect(waited).toBeGreaterThan(0)
  })
})

describe.each(['icebeam', 'stealthrock'])('%s at a Zoroark that fainted in disguise', (move) => {
  // Scene: Bob's Zoroark stands as Dragonite and faints by its own Memento. Alice's move comes
  // second and names Zoroark. Then Dragonite itself comes in.
  it('leaves the battle running for either player', () => {
    const p2 = [
      setOf('Zoroark', 'illusion', ['memento']),
      setOf('Dragonite', 'pressure', ['splash']),
    ]
    const game = new Simulated(NO_PREVIEW, { p1: [setOf('Regice', 'clearbody', [move])], p2 })
    expect(game.choose('p1', 'move 1|1') && game.choose('p2', 'move 1|2')).toBe(true)
    game.battle.sendUpdates()
    expect(game.live.p1.log).toContain('|p2: Zoroark')
    game.choose('p2', 'switch 2|4')
    game.battle.sendUpdates()
    for (const near of PLAYERS) {
      const { events } = buildBattleScript(game.live[near].log, near)
      expect(events.at(-1)).toMatchObject({ kind: 'turn', number: 2 })
    }
  })
})

describe('a choice Showdown does not take', () => {
  const foe = (name: string, ability: string) => [
    setOf(name, ability, ['splash']),
    setOf('Mew', 'synchronize', ['splash']),
  ]

  it('may be a switch of a trapped Pokémon, which the next request names', () => {
    const p1 = foe('Blissey', 'naturalcure')
    const game = new Simulated(NO_PREVIEW, { p1, p2: foe('Dugtrio', 'arenatrap') })
    const pick: PlayerPick = { kind: 'switch', slot: 1 }
    const first = game.answer('p1', pick)
    expect(first).toEqual({ choice: 'switch 2|1' })
    expect(game.choose('p1', 'switch 2|1')).toBe(false)
    expect(game.live.p1.error).toMatch(/^\[Unavailable choice\]/)
    expect(game.answer('p1', pick)).toEqual({ reason: 'trapped' })
  })

  it('is another move than the one a Pokémon is locked in', () => {
    const p1 = [
      setOf('Dragonite', 'innerfocus', ['roost', 'outrage']),
      setOf('Mew', 'synchronize', ['splash']),
    ]
    const game = new Simulated(NO_PREVIEW, { p1, p2: foe('Snorlax', 'thickfat') })
    game.choose('p1', 'move 2|1')
    game.choose('p2', 'move 1|2')
    game.battle.sendUpdates()
    expect(game.answer('p1', { kind: 'move', slot: 0 })).toEqual({ choice: 'move 1|3' })
    expect(game.answer('p1', { kind: 'move', slot: 1 })).toEqual({ reason: 'locked' })
    expect(game.answer('p1', { kind: 'switch', slot: 1 })).toEqual({ reason: 'trapped' })
  })
})
