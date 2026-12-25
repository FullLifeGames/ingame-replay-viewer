import type { Protocol } from '@pkmn/protocol'
import { describe, expect, it } from 'vitest'

import { Gen9Game } from '../src/gen3/live-sim-testing.ts'
import { RELAY_KEYS, RELAY_VERSION } from '../src/live/relay.ts'
import {
  foeTeamOf,
  hasEnded,
  practiceActor,
  roomAct,
  runRandom,
  speciesIn,
  storedIn,
  teamOf,
} from './live-emerald-practice-picks.ts'
import { DEFAULT_SEED } from './live-emerald-practice-options.ts'
import { pickChoice, seededRandom } from './live-opponent.ts'
import { GEN9_TEAM_A, GEN9_TEAM_B } from './live-teams-gen9.ts'
import { packedTeams } from './live-teams.ts'

/** Twelve whole battles take about 5 s on a free machine, and more beside other specs. */
const BATTLES_MS = 60_000

// Scene: the Emerald run's end lines come from the battle's one end rule (src/live/battle.ts).
describe('hasEnded', () => {
  it('says a win and a tie, with or without the second pipe, and nothing else', () => {
    expect(['|win|Bob', '|tie', '|tie|'].map(hasEnded)).toEqual([true, true, true])
    expect(['|turn|3', '|-damage|p1a: A|0 fnt', '|move|p1a: A|Tie|p2a: B'].map(hasEnded)).toEqual([
      false,
      false,
      false,
    ])
  })
})

const bare = (choice: string) => choice.replace(/\|.*$/, '')

/** The foe answers its open request at random, as Practice Foe does. */
function foeAnswers(game: Gen9Game, random: () => number): void {
  const { request } = game.live.p2
  if (!game.waitsFor('p2') || request === undefined) return
  if (!game.offer('p2', bare(pickChoice(request, random) ?? ''))) game.offer('p2', 'default')
}

/** The kinds of the acts of a whole battle of the two sample teams, with `tera` for a Tera. Both
 * sides pick by `seed`, as in the run; the server's rolls are the simulator's. */
function scenesOf(seed: number, rolls: number): Set<string> {
  const teams = { p1: [...GEN9_TEAM_A], p2: [...GEN9_TEAM_B] }
  const game = new Gen9Game(teams, 'gen9ou', `${String(rolls) as `${number}`},2,3,4`)
  const foe = seededRandom(seed)
  const actor = practiceActor(seed)
  const seen = new Set<string>()
  game.offer('p1', 'team 1')
  foeAnswers(game, foe)
  while (game.winner === undefined) {
    const { request } = game.live.p1
    if (game.waitsFor('p1') && request !== undefined) {
      const { kind, choice } = actor(request)
      seen.add(kind)
      if (choice?.includes('terastallize') === true) seen.add('tera')
      if (choice !== undefined) game.offer('p1', bare(choice))
    }
    foeAnswers(game, foe)
  }
  return seen
}

describe('the near side’s picks of the run through the add-on (#194)', () => {
  it(
    'bring every scene in most battles, since the server’s rolls have no fixed seed',
    () => {
      const want = ['move', 'tera', 'switch', 'forced', 'bag', 'locked']
      const whole = Array.from({ length: 12 }, (_, rolls) => scenesOf(DEFAULT_SEED, rolls + 1))
      const full = whole.filter((seen) => want.every((scene) => seen.has(scene)))
      expect(full.length).toBeGreaterThanOrEqual(11)
    },
    BATTLES_MS,
  )

  it('terastallize at the first menu, which opens the action and the move menu', () => {
    const teams = { p1: [...GEN9_TEAM_A], p2: [...GEN9_TEAM_B] }
    const game = new Gen9Game(teams, 'gen9ou')
    game.choose('team 1', 'team 1')
    const request = game.live.p1.request as Protocol.Request
    const act = practiceActor(DEFAULT_SEED)(request)
    expect(act.kind).toBe('move')
    expect(act.keys.want.gimmick).toBe(true)
    const place = String(act.keys.want.slot + 1)
    expect(act.choice).toBe(`move ${place} terastallize|${String(request.rqid)}`)
  })

  it('name a switch by its row in the request, as Showdown reads it', () => {
    const teams = { p1: [...GEN9_TEAM_A], p2: [...GEN9_TEAM_B] }
    const game = new Gen9Game(teams, 'gen9ou')
    game.choose('team 1', 'team 1')
    const actor = practiceActor(DEFAULT_SEED)
    const request = game.live.p1.request as Protocol.Request
    actor(request)
    expect(actor(request)).toMatchObject({ kind: 'bag', choice: undefined })
    // The Tera is spent; Rillaboom, the Choice Band's holder, stands sixth.
    const spent = structuredClone(request) as Protocol.MoveRequest
    delete spent.active[0]?.canTerastallize
    expect(actor(spent)).toMatchObject({
      kind: 'switch',
      choice: `switch 6|${String(request.rqid)}`,
    })
  })
})

describe('the run’s team and the stored battle', () => {
  it('takes the first sample team of its format, and its species in the team’s order', () => {
    expect(teamOf('gen9ou')).toEqual(packedTeams().find(({ format }) => format === 'gen9ou'))
    expect(teamOf('gen9doublesou').name).toContain('Incineroar')
    expect(speciesIn('gen9vgc2025regi')[0]).toBe('Flutter Mane')
    expect(speciesIn('gen9ou')).toEqual(GEN9_TEAM_A.map(({ species }) => species))
  })

  // Scene: Blue's picks by default must not flinch or redirect Red's in the room's double (#251).
  it('gives the friend in the battle room the other team in a double alone', () => {
    expect(foeTeamOf('gen9ou')).toEqual(teamOf('gen9ou'))
    expect(foeTeamOf('gen9doublesou').name).toContain('Kingambit')
  })

  it('reads the turn, the open request and each refusal from the add-on’s store', () => {
    const none = { request: undefined, log: '', turn: 0, refusals: [], keys: [] }
    expect(storedIn(new Map())).toEqual(none)
    const request = '{"requestType":"wait","side":{"name":"A","id":"p1","pokemon":[]},"rqid":8}'
    const error = "|error|[Unavailable choice] Can't switch: The active Pokémon is trapped"
    const messages = ['|init|battle', '|start\n|turn|1', '|turn|12', error, `|request|${request}`]
    const battle = { version: RELAY_VERSION, room: 'battle-gen9ou-1', messages, state: 'playing' }
    expect(storedIn(new Map([[RELAY_KEYS.battle, battle]]))).toMatchObject({
      request: { rqid: 8 },
      turn: 12,
      refusals: [error],
      keys: [RELAY_KEYS.battle],
    })
  })
})

// Scene: the run in Showdown's battle room plans its turns: a move, then a switch (#248).
describe('the near side’s act in the battle room (#248)', () => {
  const atTurnOne = () => {
    const game = new Gen9Game({ p1: [...GEN9_TEAM_A], p2: [...GEN9_TEAM_B] }, 'gen9ou', '1,2,3,4')
    game.offer('p1', 'team 1')
    game.offer('p2', 'team 1')
    const { request } = game.live.p1
    if (request === undefined) throw new Error('no request at turn 1')
    return request
  }

  it('draws the same numbers for the same seed', () => {
    const [one, other] = [runRandom(3), runRandom(3)]
    expect([one(), one()]).toEqual([other(), other()])
  })

  it('picks a move without Terastallization when a move is wanted', () => {
    const { kind, choice, keys } = roomAct(atTurnOne(), 'move', seededRandom(1))
    expect([kind, keys.want.gimmick]).toEqual(['move', false])
    expect(choice).toMatch(/^move [1-4](\||$)/)
  })

  it('sends in another Pokémon when a switch is wanted', () => {
    const { kind, choice } = roomAct(atTurnOne(), 'switch', seededRandom(1))
    expect(kind).toBe('switch')
    expect(choice).toMatch(/^switch [2-6](\||$)/)
  })
})
