import type { Protocol } from '@pkmn/protocol'
import { describe, expect, it } from 'vitest'

import { Gen9Game } from '../src/gen3/live-sim-testing.ts'
import { runOptions } from './live-emerald-practice-options.ts'
import {
  DoubleRound,
  friendChoice,
  randomDoubleAct,
  runRandom,
  wholeAct,
} from './live-emerald-practice-picks.ts'
import { EMERALD_CHECKS, WHOLE_CHECKS, wantedChecks } from './live-emerald-room-checks.ts'
import {
  type Booked,
  bookedOf,
  dynamaxFaults,
  judgeBattle,
  requestFaults,
} from './live-emerald-room-whole.ts'
import { randomBattle, type RandomPair } from './live-random-teams.ts'

/** A whole battle takes a few seconds, more beside other specs. */
const LIMIT = { timeout: 60_000 }

const LOG = [
  '|turn|1',
  '|move|p1a: Gogoat|Bulk Up|p1a: Gogoat',
  '|turn|2',
  '|switch|p1a: Raikou|Raikou, L82|1/1',
  '|turn|3',
  '|move|p1a: Raikou|Calm Mind|p1a: Raikou',
  '|win|Alice',
]

const pick = (turn: number, name: string, more: Partial<Booked> = {}): Booked => ({
  turn,
  rqid: turn,
  place: 0,
  forced: false,
  by: 'p1',
  made: { kind: name === 'Raikou' ? 'switch' : 'move', name },
  from: 0,
  ...more,
})

const PICKS = [pick(1, 'Bulk Up'), pick(2, 'Raikou'), pick(3, 'Calm Mind')]

// Scene: a whole battle in the battle room, judged against the server's log (#258).
describe('the judge of a whole battle', () => {
  it('passes where each turn has a pick of the game that the log shows', () => {
    expect(judgeBattle(LOG, PICKS)).toEqual({
      missing: [],
      faults: [],
      picks: 3,
      turns: 3,
      unseen: 0,
    })
  })

  it('fails on a turn without a pick of the game, by its number', () => {
    const { missing } = judgeBattle(LOG, [PICKS[0], PICKS[2]] as Booked[])
    expect(missing).toEqual(['turn 2: no pick of the game'])
    expect(judgeBattle([], []).missing).toEqual(['the log holds no turn'])
  })

  it('fails on a pick that the log shows as another', () => {
    const { faults } = judgeBattle(LOG, [pick(1, 'Surf'), ...PICKS.slice(1)])
    expect(faults).toEqual(['turn 1: the pick was move Surf, the server’s log shows move Bulk Up'])
  })

  it('takes the last pick of a decision, as after a refusal', () => {
    const judged = judgeBattle(LOG, [pick(1, 'Surf'), ...PICKS])
    expect(judged.faults).toEqual([])
    expect(judged.picks).toBe(3)
  })

  it('reads a forced switch from the lines after its menu, and counts a revival unseen', () => {
    const forced = pick(1, 'Raikou', { forced: true, rqid: 9, from: 3 })
    const revival = pick(2, '', { forced: true, rqid: 8, made: undefined })
    const judged = judgeBattle(LOG, [...PICKS, forced, revival])
    expect(judged).toMatchObject({ faults: [], picks: 5, unseen: 1 })
  })

  it('leaves open a switch that Illusion disguises, and no other', () => {
    const shows = ['Zoroark', 'Raikou']
    const fox = pick(2, 'Zoroark', { made: { kind: 'switch', name: 'Zoroark' }, shows })
    const picks = [PICKS[0], fox, PICKS[2]] as Booked[]
    expect(judgeBattle(LOG, picks)).toMatchObject({ faults: [], unseen: 1 })
    const plain = { ...fox, shows: ['Zoroark'] }
    expect(judgeBattle(LOG, [PICKS[0], plain, PICKS[2]] as Booked[]).faults).toHaveLength(1)
  })

  it('misses where no line can show more than half of the picks', () => {
    const unshown = (turn: number) =>
      pick(turn, '', { forced: true, rqid: 10 + turn, made: undefined })
    const half = judgeBattle(LOG, [...PICKS, unshown(1), unshown(2), unshown(3)])
    expect(half).toMatchObject({ faults: [], picks: 6, unseen: 3 })
    const most = judgeBattle(LOG, [PICKS[0] as Booked, unshown(1), unshown(2)])
    expect(most.faults).toEqual(['no line can show 2 of the 3 picks, more than half'])
  })

  it('says of the request what it holds it to: Showdown’s first one', () => {
    expect(EMERALD_CHECKS.request).toBe(
      'at each menu of a whole battle Showdown’s request holds the party of its first one',
    )
  })

  it('takes no move that an ability calls for the pick', () => {
    const bounced = '|move|p1a: Gogoat|Surf|p2a: Blissey|[from] ability: Magic Bounce'
    const log = [...LOG.slice(0, 1), bounced, ...LOG.slice(1)]
    expect(judgeBattle(log, PICKS).faults).toEqual([])
  })

  it('holds each request to the party of the first one', () => {
    const of = (...idents: string[]) =>
      ({ side: { pokemon: idents.map((ident) => ({ ident })) } }) as unknown as Protocol.Request
    const first = of('p1: A', 'p1: B')
    expect(requestFaults(first, of('p1: B', 'p1: A'))).toEqual([])
    expect(requestFaults(first, of('p1: A', 'p1: C'))).toEqual([
      'the request holds p1: C, the game’s party does not',
      'the game’s party holds p1: B, the request does not',
    ])
  })
})

describe('the options and the checks of a whole battle', () => {
  const of = (args: string) => () => runOptions(args.split(' '))

  it('take --whole in the room with Gen 9 OU and the random formats, for 150 minutes', () => {
    for (const format of ['gen9ou', 'gen9doublesou', 'gen9randombattle']) {
      const options = of(`--frames out --room --whole --format ${format}`)()
      expect(options).toMatchObject({ format, minutes: 150, room: { whole: true } })
    }
    expect(of('--frames out --room --whole --format gen9randomdoublesbattle')()).toBeDefined()
    expect(of('--frames out --room')().minutes).toBe(70)
    expect(of('--frames out --whole')).toThrow('--room')
    expect(of('--frames out --room --whole --format gen9nationaldex')).toThrow('with --whole')
  })

  it('leave the checks of the other runs as they were', () => {
    const others = [...wantedChecks(true), ...wantedChecks(true, true)]
    for (const only of ['request', 'turns', 'picks', 'winner'] as const) {
      expect(others).not.toContain(only)
      expect(WHOLE_CHECKS).toContain(only)
    }
  })
})

interface Red {
  readonly game: Gen9Game
  readonly random: () => number
  readonly species: readonly string[]
  readonly booked: Booked[]
}

const linesOf = (game: Gen9Game): string[] => game.live.p2.log.split('\n')

/** Red's choice as the run makes it: the keys of each menu, and the one answer that goes out. */
function redChoice({ game, random, species }: Red, request: Protocol.Request): string {
  if (game.live.p1.log.includes('|gametype|singles'))
    return wholeAct(request, random, species).choice ?? ''
  const round = new DoubleRound(species)
  for (;;) {
    const at = round.open(request, game.live.p1.log)
    const choice = round.made(at, randomDoubleAct(at, random))
    if (choice !== undefined) return choice
  }
}

/** Red's turn: its choice goes to the simulator, and a pick it takes is booked. */
function redPlays(red: Red, doubles: boolean): void {
  const { game, booked } = red
  const { request, log } = game.live.p1
  if (request === undefined) return
  const turn = Number([...log.matchAll(/^\|turn\|(\d+)$/gm)].at(-1)?.[1] ?? 0)
  const from = linesOf(game).length
  const choice = redChoice(red, request)
  // A trap that the request does not tell of refuses a switch; the game asks again.
  if (!game.offer('p1', choice.replace(/\|\d+$/, ''))) game.offer('p1', 'default')
  else booked.push(...bookedOf({ request, turn, choice, from, doubles }))
}

/** The friend's turn, from the request as a client holds it. */
function bluePlays(game: Gen9Game, random: () => number): void {
  const { request } = game.live.p2
  const choice = friendChoice(JSON.stringify(request), random) ?? 'default'
  if (!game.offer('p2', choice.replace(/\|\d+$/, ''))) game.offer('p2', 'default')
}

/** A whole battle of `pair` picked as the run picks it, to its winner. */
function playWhole(pair: RandomPair, seed: number) {
  const { format, teams } = randomBattle(pair)
  const game = new Gen9Game(teams, format, `${String(seed) as `${number}`},2,3,4`)
  const first = game.live.p1.request
  const species = first?.side?.pokemon.map((mon) => mon.speciesForme) ?? []
  const red: Red = { game, random: runRandom(seed), species, booked: [] }
  const blue = runRandom(seed + 1)
  const faults: string[] = []
  while (game.winner === undefined) {
    const { request } = game.live.p1
    if (first && request) faults.push(...requestFaults(first, request))
    if (game.waitsFor('p1')) redPlays(red, format.includes('doubles'))
    if (game.waitsFor('p2')) bluePlays(game, blue)
  }
  const judged = judgeBattle(linesOf(game), red.booked)
  const dynamax = dynamaxFaults(linesOf(game), red.booked)
  return { judged, faults, dynamax, winner: game.winner }
}

describe('whole random battles as the run picks them', () => {
  it.each(['plain', 'ownZoroark', 'plainDouble', 'ownZoroarkDouble'] as const)(
    '%s ends with a winner, a pick of each turn in the log',
    LIMIT,
    (pair) => {
      for (const seed of [1, 2, 3]) {
        const { judged, faults, winner } = playWhole(pair, seed)
        expect(winner).toBeDefined()
        expect(faults).toEqual([])
        expect([judged.missing, judged.faults]).toEqual([[], []])
        expect(judged.turns).toBeGreaterThan(4)
      }
    },
  )

  it.each(['plain8', 'ownZoroark8'] as const)(
    '%s takes the Dynamax on offer and names each Max Move',
    LIMIT,
    (pair) => {
      for (const seed of [1, 2, 3]) {
        const { judged, dynamax } = playWhole(pair, seed)
        expect([judged.missing, judged.faults, dynamax]).toEqual([[], [], []])
      }
    },
  )

  it('reads a request it cannot read as the server’s default', () => {
    expect(friendChoice('not a request', runRandom(1))).toBe('default')
  })
})
