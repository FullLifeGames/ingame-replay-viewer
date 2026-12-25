// The Gen 9 OU battle of the module's live run (scripts/wasm-live.ts, #194) without the game: the
// simulator (src/gen3/live-sim-testing.ts) plays the two teams of a setup, by default the practice
// battle's sample teams, the page's own player (src/web/live/emerald-play.ts) turns the near side's
// messages into parts and its picks into choices, and the foe answers at random. `look` is one look
// of the page at the live block after a frame. One seed gives the simulator's rolls and both sides'
// picks.
import type { Protocol } from '@pkmn/protocol'
import type { PokemonSet } from '@pkmn/sim'

import { Gen9Game } from '../src/gen3/live-sim-testing.ts'
import { asksRevival } from '../src/live/revival.ts'
import type { Player, Side } from '../src/script/types.ts'
import { emeraldPlayer } from '../src/web/live/emerald-play.ts'
import type { LiveMirror } from '../src/web/wasm/live-channel.ts'
import { pickChoice, seededRandom } from './live-opponent.ts'
import { GEN9_TEAM_A, GEN9_TEAM_B } from './live-teams-gen9.ts'
import { type NearAct, NearActor } from './wasm-live-acts.ts'
import { type PartyNow, partyOf } from './wasm-live-parties.ts'

const ROOM = 'battle-gen9ou-1'
const PLAYER_OF = { near: 'p1', far: 'p2' } as const satisfies Record<Side, Player>
/** The foe's own row of random numbers, apart from the near side's. */
const FOE_SEED = 1_000_003

/** The battle a run plays: both teams, and whether Revival Blessing is one of its scenes. */
export interface Setup {
  readonly teams: Readonly<Record<Player, readonly PokemonSet[]>>
  readonly revival?: boolean
}

/** The practice battle's two sample teams. */
export const PRACTICE: Setup = { teams: { p1: GEN9_TEAM_A, p2: GEN9_TEAM_B } }

/** What the near side did, counted as the simulator took it or a menu ended. */
export interface Scenes {
  moves: number
  switches: number
  /** Switches from the list that a faint or U-turn opened. */
  forced: number
  teras: number
  /** The Bag, which the page answers with its line. */
  bag: number
  /** A move the Choice Band locks, which the page answers with its line. */
  locked: number
  /** A pick Showdown refused. */
  refused: number
  /** A Pokémon revived from the list for reviving, counted in a run with Revival Blessing. */
  revived?: number
}

const IDLE: LiveMirror = { menu: 0, state: 'idle', end: 'none', slot: 0, tera: false, target: 0 }

interface OpenMenu extends NearAct {
  readonly number: number
}

/** What the page does after one look. */
export interface Look {
  readonly append?: Uint8Array
  readonly close?: number
  /** The menu that stands open since this look, with the near side's act in it. */
  readonly menu?: OpenMenu
}

function joined(parts: readonly Uint8Array[]): Uint8Array {
  const bytes = new Uint8Array(parts.reduce((sum, { length }) => sum + length, 0))
  parts.reduce((at, part) => (bytes.set(part, at), at + part.length), 0)
  return bytes
}

/** The choice without its request's ID, which the server takes off before the simulator. */
const withoutId = (choice: string): string => choice.replace(/\|.*$/, '')

/** The turn a battle's log stands at, 0 before the first. */
export const turnOf = (log: string): number =>
  Number([...log.matchAll(/^\|turn\|(\d+)$/gm)].at(-1)?.[1] ?? 0)

export class LiveDuel {
  /** The stream's first part, which the game starts with. */
  readonly stream: Uint8Array
  readonly scenes: Scenes
  /** Each choice of the near side in order, the refused ones marked. */
  readonly choices: string[] = []
  private readonly teams: Setup['teams']
  private readonly sim: Gen9Game
  private readonly actor: NearActor
  private readonly foe: () => number
  private readonly sent: string[] = []
  private readonly parts: Uint8Array[] = []
  private closing: number | undefined
  private mirror = IDLE
  private fed = 0
  private opened = 0
  private readonly player = emeraldPlayer({
    say: () => undefined,
    chose: ({ choice }) => this.sent.push(choice),
    notShown: () => undefined,
  })

  constructor(seed: number, { teams: sets, revival }: Setup = PRACTICE) {
    const near = seededRandom(seed)
    this.foe = seededRandom(seed + FOE_SEED)
    this.teams = sets
    this.scenes = {
      moves: 0,
      switches: 0,
      forced: 0,
      teras: 0,
      bag: 0,
      locked: 0,
      refused: 0,
      ...(revival === true ? { revived: 0 } : {}),
    }
    this.actor = new NearActor(
      sets.p1.map(({ species }) => species),
      near,
    )
    const teams = { p1: [...sets.p1], p2: [...sets.p2] }
    this.sim = new Gen9Game(teams, 'gen9ou', `${String(seed) as `${number}`},2,3,4`)
    // Team Preview: the player picks the lead in the Showdown tab, before Emerald starts.
    const lead = this.request('p1')
    this.sim.offer('p1', withoutId(pickChoice(lead, near) ?? ''))
    this.settle()
    const started: Uint8Array[] = []
    this.player.picked({
      start: (stream) => started.push(stream),
      append: (part) => this.parts.push(part),
      close: (menu) => (this.closing = menu),
      mirror: () => this.mirror,
      // No game plays here: the battle is over when the simulator's is.
      finished: () => this.sim.winner !== undefined,
    })
    const [stream] = started
    if (stream === undefined) throw new Error('the first part never came')
    this.stream = stream
  }

  /** The winner, once the simulator's battle ended. */
  get winner(): Player | 'tie' | undefined {
    return this.sim.winner
  }

  /** The battle's turn now. */
  get turn(): number {
    return turnOf(this.sim.live.p1.log)
  }

  party(side: Side): PartyNow {
    const player = PLAYER_OF[side]
    return partyOf(this.teams[player], this.sim.live[player].request)
  }

  /** One look of the page after a frame, at the live block `mirror`. */
  look(mirror: LiveMirror): Look {
    this.mirror = mirror
    this.player.tick()
    for (const choice of this.sent.splice(0)) this.hand(choice)
    const progress = this.player.progress()
    if (progress.phase === 'stopped') throw new Error(`the page stopped: ${progress.stopped}`)
    const { closing } = this
    this.closing = undefined
    const opens = progress.phase === 'menu' && progress.menu !== this.opened
    return {
      ...(this.parts.length === 0 ? {} : { append: joined(this.parts.splice(0)) }),
      ...(closing === undefined ? {} : { close: closing }),
      ...(opens ? { menu: this.openMenu(progress.menu) } : {}),
    }
  }

  private request(player: Player) {
    const { request } = this.sim.live[player]
    if (request === undefined) throw new Error(`${player} has no request`)
    return request
  }

  private openMenu(number: number): OpenMenu {
    this.opened = number
    const act = this.actor.act(this.request('p1'))
    if (act.kind === 'bag' || act.kind === 'locked') this.scenes[act.kind] += 1
    return { number, ...act }
  }

  /** The near side's choice reaches the simulator, and what follows reaches the page. */
  private hand(choice: string): void {
    const request = this.request('p1')
    const taken = this.sim.offer('p1', withoutId(choice))
    this.choices.push(`${withoutId(choice)}${taken ? '' : ' (refused)'}`)
    if (taken) this.count(choice, request)
    else this.scenes.refused += 1
    this.settle()
  }

  private count(choice: string, request: Protocol.Request): void {
    if (choice.startsWith('move')) this.scenes.moves += 1
    else if (asksRevival(request)) this.scenes.revived = (this.scenes.revived ?? 0) + 1
    else this.scenes[request.requestType === 'move' ? 'switches' : 'forced'] += 1
    if (choice.includes('terastallize')) this.scenes.teras += 1
  }

  /** The foe answers each request it has, then the page takes the messages that came. */
  private settle(): void {
    while (this.sim.waitsFor('p2')) {
      const choice = pickChoice(this.request('p2'), this.foe) ?? ''
      if (!this.sim.offer('p2', withoutId(choice))) this.sim.offer('p2', 'default')
    }
    const { p1 } = this.sim.messages
    while (this.fed < p1.length) {
      const text = p1[this.fed] ?? ''
      this.fed += 1
      this.player.receive(ROOM, text)
    }
  }
}
