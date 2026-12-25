// Whole Champions battles in the pinned server's own simulator, the only one here that has the
// format, through the live stream as Emerald's page builds it (#252): the first part at the first
// request for a move, a part for each place that is asked, and the END. Both sides pick by chance
// and Mega Evolve when they are offered it. It skips without the checkout's build
// (node scripts/live-server.ts --fetch).
import { existsSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'

import type { Protocol } from '@pkmn/protocol'
import { describe, expect, it } from 'vitest'

import { type Ask, beginLive, type LiveStream, nextPart } from '../src/gen3/live.ts'
import { NO_BATTLE, receive } from '../src/live/battle.ts'
import type { LiveBattle } from '../src/live/battle.ts'
import type { PlacePick } from '../src/live/answer.ts'
import { choiceOf, drawPick, isDouble, placePicks } from '../src/live/draw.ts'
import { buildBattleScript } from '../src/script/build.ts'
import type { BattleScript } from '../src/script/events.ts'
import { seededRandom } from './live-opponent.ts'
import {
  CHAMPIONS_OU_FAR,
  CHAMPIONS_OU_NEAR,
  CHAMPIONS_VGC_FAR,
  CHAMPIONS_VGC_NEAR,
} from './live-teams-gen9-champions.ts'

const SIM = join(import.meta.dirname, '..', '.cache', 'showdown', 'server', 'dist', 'sim')

type Player = 'p1' | 'p2'

interface ServerBattle {
  readonly ended: boolean
  setPlayer(player: Player, options: { name: string; team: unknown }): void
  sendUpdates(): void
  choose(player: Player, choice: string): boolean
  sides: readonly { isChoiceDone(): boolean }[]
}

interface ServerSim {
  Battle: new (options: {
    formatid: string
    seed: string
    send: (type: string, data: string | string[]) => void
  }) => ServerBattle
  readonly extractChannelMessages: (text: string, channels: number[]) => Record<number, string[]>
}

/** A battle on the server's simulator with what both connections receive. */
class Champions {
  readonly live: Record<Player, LiveBattle> = { p1: NO_BATTLE, p2: NO_BATTLE }
  readonly battle: ServerBattle
  private requests = 0

  constructor(format: string, teams: Record<Player, unknown>, seed: string) {
    const require = createRequire(import.meta.url)
    const sim = require(SIM) as ServerSim
    const { extractChannelMessages } = require(`${SIM}/battle`) as ServerSim
    this.battle = new sim.Battle({
      formatid: format,
      seed,
      send: (type, data) => {
        const text = [data].flat().join('\n')
        if (type === 'update') {
          const messages = extractChannelMessages(text, [1, 2])
          this.receive('p1', (messages[1] ?? []).join('\n'))
          this.receive('p2', (messages[2] ?? []).join('\n'))
        } else if (type === 'sideupdate') {
          const player = text.startsWith('p1') ? 'p1' : 'p2'
          this.receive(player, this.numbered(text.slice('p1\n'.length)))
        }
      },
    })
    this.battle.setPlayer('p1', { name: 'Alice', team: structuredClone(teams.p1) })
    this.battle.setPlayer('p2', { name: 'Bob', team: structuredClone(teams.p2) })
    this.battle.sendUpdates()
  }

  private receive(player: Player, text: string) {
    this.live[player] = receive(this.live[player], text)
  }

  private numbered(line: string): string {
    if (!line.startsWith('|request|{')) return line
    this.requests += 1
    return line.replace(/\}$/, `,"rqid":${String(this.requests)}}`)
  }

  /** The open request of `player` while the simulator waits for a choice. */
  asks(player: Player): Protocol.Request | undefined {
    const { request } = this.live[player]
    const side = this.battle.sides[player === 'p1' ? 0 : 1]
    if (request === undefined || request.requestType === 'wait') return undefined
    return side?.isChoiceDone() === false ? request : undefined
  }

  offer(player: Player, choice: string): boolean {
    const taken = this.battle.choose(player, choice)
    this.battle.sendUpdates()
    return taken
  }
}

type Sample = <T>(list: readonly T[]) => T

/** A pick for the request's places, and the choice with `mega` behind each move that offers it. */
function draw(request: Protocol.Request, sample: Sample) {
  const single = () => {
    const answers = placePicks(request, 0).filter((pick) => choiceOf(request, [pick]) !== undefined)
    const picks = [sample(answers)]
    return { picks, choice: choiceOf(request, picks) ?? '' }
  }
  const { picks, choice } = isDouble(request)
    ? (drawPick(request, sample) ?? { picks: [], choice: 'default' })
    : single()
  // A double's draw takes a Mega Evolution by itself now and then.
  let taken = picks.some((pick) => pick.kind === 'move' && pick.gimmick === 'mega')
  const words = choice.split(', ').map((part, place) => {
    if (request.requestType !== 'move' || taken || !part.startsWith('move ')) return part
    if (request.active[place]?.canMegaEvo !== true) return part
    taken = true
    return `${part} mega`
  })
  return { picks, choice: words.join(', ') }
}

/** The team order at Team Preview: the Mega's holder leads, the others follow by chance. */
function previewOf(request: Protocol.Request, sample: Sample): string {
  const left = (request.side?.pokemon ?? []).map((_, at) => at + 1).slice(1)
  const order = [1]
  while (left.length > 0) order.push(...left.splice(left.indexOf(sample(left)), 1))
  const bring = 'maxChosenTeamSize' in request ? Number(request.maxChosenTeamSize) : order.length
  return `team ${order.slice(0, bring).join('')}`
}

/** The page's side of a battle: the stream, fed at each request of the player's. */
class Page {
  stream: LiveStream | undefined
  private seen = -1

  ask(game: Champions, request: Protocol.Request, picks: readonly PlacePick[]) {
    if (request.rqid === this.seen) return
    this.seen = request.rqid
    const script = buildBattleScript(game.live.p1.log, 'p1')
    this.stream ??= this.begin(script, request)
    this.grow(script, request)
    // A double's second place gets its own part, which holds its CHOOSE alone.
    if (isDouble(request) && picks[0] !== undefined) {
      this.grow(script, request, { picks: picks.slice(0, 1) })
    }
  }

  private begin(script: BattleScript, request: Protocol.Request): LiveStream {
    if (request.requestType !== 'move') throw new Error('no request for a move at turn 1')
    return beginLive(script, request).stream
  }

  private grow(script: BattleScript, request?: Protocol.Request, ask?: Ask) {
    if (this.stream === undefined) return
    this.stream = nextPart(this.stream, script, request, ask)?.stream ?? this.stream
  }

  end(game: Champions) {
    this.grow(buildBattleScript(game.live.p1.log, 'p1'))
  }
}

/** One choice of `player`, with the page's part for p1's request. */
function turn(game: Champions, page: Page, player: Player, sample: Sample): boolean {
  const request = game.asks(player)
  if (request === undefined) return false
  if (request.requestType === 'team') {
    expect(game.offer(player, previewOf(request, sample))).toBe(true)
    return true
  }
  const { picks, choice } = draw(request, sample)
  if (player === 'p1') page.ask(game, request, picks)
  // The one refusal that a request cannot foresee is a hidden trap.
  if (!game.offer(player, choice)) expect(game.offer(player, 'default')).toBe(true)
  return true
}

function play(format: string, teams: Record<Player, unknown>, seed: number) {
  const game = new Champions(format, teams, `${String(seed)},2,3,4`)
  const random = seededRandom(seed)
  const sample: Sample = <T>(list: readonly T[]) => list[Math.floor(random() * list.length)] as T
  const page = new Page()
  for (let step = 0; step < 600 && !game.battle.ended; step += 1) {
    const moved = [turn(game, page, 'p1', sample), turn(game, page, 'p2', sample)]
    if (!moved.includes(true)) break
  }
  page.end(game)
  return { game, page }
}

describe.skipIf(!existsSync(SIM))('whole Champions battles through the live stream', () => {
  it.each([
    ['gen9championsou', 1],
    ['gen9championsou', 2],
    ['gen9championsvgc2026regmd', 3],
    ['gen9championsvgc2026regmd', 4],
  ] as const)(
    'plays %s with seed %i to the END, with a Mega Evolution',
    (format, seed) => {
      const teams = format.endsWith('ou')
        ? { p1: CHAMPIONS_OU_NEAR, p2: CHAMPIONS_OU_FAR }
        : { p1: CHAMPIONS_VGC_NEAR, p2: CHAMPIONS_VGC_FAR }
      const { game, page } = play(format, teams, seed)

      expect(game.battle.ended).toBe(true)
      expect(game.live.p1.log).toContain('|-mega|')
      expect(page.stream?.ended).toBe(true)
    },
    30_000,
  )
})
