// The Gen 9 battle of the module's live run (scripts/wasm-live.ts, #194) without the game: the
// simulator (src/gen3/live-sim-testing.ts) plays the two teams of a setup, by default the practice
// battle's sample teams in a single (a double's setup: wasm-live-double-setups.ts), the page's own
// player (src/web/live/emerald-play.ts) turns the near side's messages into parts and its picks
// into choices, and the foe answers at random. `look` is one look of the page at the live block
// after a frame. One seed gives the simulator's rolls and both sides' picks.
import type { Protocol } from '@pkmn/protocol'
import type { PokemonSet } from '@pkmn/sim'

import { Gen9Game } from '../src/gen3/live-sim-testing.ts'
import type { LivePart } from '../src/gen3/live.ts'
import type { LiveBattle } from '../src/live/battle.ts'
import { POSITION } from '../src/gen3/stream/format.ts'
import type { Player, Side } from '../src/script/types.ts'
import { emeraldPlayer } from '../src/web/live/emerald-play.ts'
import type { FirstKept } from '../src/web/live/first-kept.ts'
import type { LiveMirror } from '../src/web/wasm/live-channel.ts'
import { pickChoice, seededRandom } from './live-opponent.ts'
import { GEN9_TEAM_A, GEN9_TEAM_B } from './live-teams-gen9.ts'
import type { NearAct } from './wasm-live-acts.ts'
import type { Gimmicks } from './wasm-live-gimmicks.ts'
import type { HeldScene } from './wasm-live-held.ts'
import { isDoubles, nearSide } from './wasm-live-near.ts'
import { type PartyNow, hiddenIn, partyOf, slotOfMember } from './wasm-live-parties.ts'
import { RandomJudge, scenesOfRun } from './wasm-live-random.ts'
import { type ChooseOp, GrowingStream } from './wasm-live-stream.ts'

const PLAYER_OF = { near: 'p1', far: 'p2' } as const satisfies Record<Side, Player>
const SIDES = ['near', 'far'] as const
const FIELD = {
  near: [POSITION.near, POSITION.nearRight],
  far: [POSITION.far, POSITION.farRight],
} as const
/** The foe's own row of random numbers, apart from the near side's. */
const FOE_SEED = 1_000_003

/** The battle a run plays: its format and both teams, what the near side picks at Team Preview
 * where the seed does not decide it, whether Revival Blessing is one of its scenes, the gimmicks it
 * counts (#252), the start of a battle that the page's own start refuses, and for a random battle
 * the scenes its run must hold (#258, wasm-live-random.ts). */
export interface Setup {
  readonly teams: Readonly<Record<Player, readonly PokemonSet[]>>
  /** A format's ID, with its custom rules where it has them. */
  readonly format?: string
  readonly preview?: string
  readonly revival?: boolean
  readonly gimmicks?: Gimmicks
  readonly start?: (battle: LiveBattle) => LivePart | undefined
  readonly random?: readonly string[]
  /** A double whose near side leaves the left place empty for its last Pokémon once (#261). */
  readonly leftEmpty?: true
  /** The turn at which the player's Showdown tab reloads: the game starts there (#260). Both sides
   * answer at random until then. */
  readonly late?: number
  /** The held moments the run must stand at (#265, wasm-live-held.ts): the other side's pick
   * waits for the game while it picks alone. */
  readonly held?: readonly HeldScene[]
}

/** The practice battle's two sample teams. */
export const PRACTICE: Setup = { teams: { p1: GEN9_TEAM_A, p2: GEN9_TEAM_B } }

/** A menu as the game opened it: the request it answers, and the CHOOSE and the positions with a
 * Pokémon standing, read as they are asked for. */
export interface AskedMenu {
  readonly request: Protocol.Request
  readonly turn: number
  choose(): ChooseOp
  standing(): ReadonlySet<number>
}

/** A menu's act: a single's, or a double's B back to the left Pokémon. */
export interface MenuAct {
  readonly kind: NearAct['kind'] | 'back'
  readonly keys: NearAct['keys']
  /** The keys leave a Z view before the pick (#252). */
  readonly out?: true
}

/** The near side: its pick at each menu, and the scenes it counts. */
export interface NearSide {
  readonly scenes: Readonly<Record<string, number>>
  /** The turn at which each scene came first, where the run names it. */
  readonly when?: Readonly<Record<string, number>>
  act(menu: AskedMenu): MenuAct
  /** The simulator took `choice`. */
  took(choice: string, request: Protocol.Request, turn: number): void
  /** Showdown refused a choice, where that is a scene of the run. */
  refused?(): void
}

const IDLE: LiveMirror = { menu: 0, state: 'idle', end: 'none', slot: 0, gimmick: false, target: 0 }

interface OpenMenu extends MenuAct {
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
  /** Each choice of the near side in order, the refused ones marked. */
  readonly choices: string[] = []
  /** The choices Showdown refused. */
  refusals = 0
  private readonly teams: Setup['teams']
  /** The Pokémon of a side on the field. */
  private readonly places: number
  private readonly holding: boolean
  private readonly room: string
  private readonly sim: Gen9Game
  private readonly near: NearSide
  /** A random battle's parties, which no Team Preview lists. */
  private readonly judge: RandomJudge | undefined
  private readonly wanted: Setup['random']
  private readonly foe: () => number
  private readonly sent: string[] = []
  private readonly parts: Uint8Array[] = []
  private readonly held = new GrowingStream()
  private closing: number | undefined
  private mirror = IDLE
  private fed = 0
  private opened = 0
  private readonly player: ReturnType<typeof emeraldPlayer>
  /** The first request for a move, which the tab kept over its reload. */
  private first: Protocol.Request | undefined
  /** The instructions that the game plays out of sight, and those it has played. */
  private opening = 0
  private done = 0

  constructor(seed: number, setup: Setup = PRACTICE) {
    const { teams: sets, format = 'gen9ou', preview } = setup
    const near = seededRandom(seed)
    this.foe = seededRandom(seed + FOE_SEED)
    this.teams = sets
    this.room = `battle-${format.split('@@@')[0] ?? ''}-1`
    this.places = isDoubles(format) ? 2 : 1
    this.holding = setup.held !== undefined
    this.player = emeraldPlayer({
      say: () => undefined,
      chose: ({ choice }) => this.sent.push(choice),
      notShown: () => undefined,
      ...(setup.start === undefined ? {} : { start: setup.start }),
      ...(setup.late === undefined ? {} : { kept: this.tabStore() }),
    })
    const teams = { p1: [...sets.p1], p2: [...sets.p2] }
    this.sim = new Gen9Game(teams, format, `${String(seed) as `${number}`},2,3,4`)
    this.preview(preview, near)
    this.wanted = setup.random
    this.judge = setup.random && new RandomJudge(this.request('p1'))
    this.begins(setup.late, near)
    this.near = nearSide(setup, near, this.judge?.near)
    const started: Uint8Array[] = []
    this.player.picked({
      start: (stream, opening = 0) => {
        this.opening = opening
        started.push(stream)
      },
      opening: () => this.done < this.opening,
      played: () => this.done,
      append: (part) => this.parts.push(part),
      close: (menu) => (this.closing = menu),
      mirror: () => this.mirror,
      // No game plays here: the battle is over when the simulator's is.
      finished: () => this.sim.winner !== undefined,
    })
    const [stream] = started
    if (stream === undefined) throw new Error('the first part never came')
    this.stream = stream
    this.held.add(stream)
  }

  /** Team Preview, where the battle has one: the player picks in the Showdown tab, before Emerald
   * starts. */
  private preview(picked: string | undefined, random: () => number): void {
    const lead = this.request('p1')
    if (lead.requestType !== 'team') return
    this.sim.offer('p1', picked ?? withoutId(pickChoice(lead, random) ?? ''))
  }

  get scenes(): NearSide['scenes'] {
    const { scenes } = this.near
    return this.wanted ? scenesOfRun(this.wanted, scenes, this.held.instructions()) : scenes
  }

  get when(): NearSide['when'] {
    return this.near.when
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
    const { log } = this.sim.live.p1
    const { request } = this.sim.live[player]
    if (this.judge) return this.judge.party(side, request, log, this.sim.posesOf('p2'))
    const party = partyOf(side, this.teams[player], request, log)
    if (side === 'near') return party
    return { ...party, hidden: hiddenIn(log, party.team) }
  }

  /** What the other side is asked for while it picks alone, in a run that keeps its pick back. */
  get waiting(): Protocol.SwitchRequest | undefined {
    if (!this.holding || this.sim.live.p1.request?.requestType !== 'wait') return undefined
    const request = this.sim.waitsFor('p2') ? this.sim.live.p2.request : undefined
    return request?.requestType === 'switch' ? request : undefined
  }

  /** Every instruction the page wrote so far. */
  instructions(): ReturnType<GrowingStream['instructions']> {
    return this.held.instructions()
  }

  /** The other side picks, and what follows reaches the page. */
  release(): void {
    this.foeChooses()
    this.settle()
  }

  /** One look of the page after a frame, at the live block `mirror`, with `done` instructions
   * played. */
  look(mirror: LiveMirror, done: number): Look {
    this.mirror = mirror
    this.done = done
    this.player.tick()
    for (const choice of this.sent.splice(0)) this.hand(choice)
    const progress = this.player.progress()
    if (progress.phase === 'stopped') throw new Error(`the page stopped: ${progress.stopped}`)
    const { closing } = this
    this.closing = undefined
    const opens = progress.phase === 'menu' && progress.menu !== this.opened
    const append = this.parts.length === 0 ? undefined : joined(this.parts.splice(0))
    if (append !== undefined) this.held.add(append)
    return {
      ...(append === undefined ? {} : { append }),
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
    const act = this.near.act({
      request: this.request('p1'),
      turn: this.turn,
      choose: () => this.held.lastChoose(),
      standing: () => this.standing(),
    })
    return { number, ...act }
  }

  /** Each position with a Pokémon standing and its party slot, by both requests: a side lists
   * those on the field first, the left one before the right one. */
  field(): { position: number; slot: number }[] {
    return this.listed().flatMap(({ position, team, member }) =>
      member.fainted ? [] : [{ position, slot: slotOfMember(team, member.speciesForme) }],
    )
  }

  /** Each position whose Pokémon fainted and has no successor yet. */
  emptied(): number[] {
    return this.listed().flatMap(({ position, member }) => (member.fainted ? [position] : []))
  }

  /** The member that each side's request lists at each position. */
  private listed() {
    const places = this.sim.live.p1.request
    const count = places?.requestType === 'move' ? places.active.length : this.places
    return SIDES.flatMap((side) => {
      const { team, members } = this.party(side)
      return FIELD[side].slice(0, count).flatMap((position, place) => {
        const member = members[place]
        return member === undefined ? [] : [{ position, team, member }]
      })
    })
  }

  private standing(): ReadonlySet<number> {
    return new Set(this.field().map(({ position }) => position))
  }

  /** The near side's choice reaches the simulator, and what follows reaches the page. */
  private hand(choice: string): void {
    const request = this.request('p1')
    const { turn } = this
    const taken = this.sim.offer('p1', withoutId(choice))
    this.choices.push(`${withoutId(choice)}${taken ? '' : ' (refused)'}`)
    if (taken) this.near.took(choice, request, turn)
    else {
      this.refusals += 1
      this.near.refused?.()
    }
    this.settle()
  }

  private noteDisguise(): void {
    this.judge?.note(this.sim.live.p2.request, this.sim.posesOf('p2'))
  }

  /** What the page kept in the tab before its reload. */
  private tabStore(): FirstKept {
    return {
      read: () => ({ ...(this.first && { first: this.first }) }),
      keep: () => undefined,
      drop: () => undefined,
    }
  }

  /** The page gets the battle from its start, or after a reload of the tab in turn `late`. */
  private begins(late: number | undefined, random: () => number): void {
    if (late === undefined) this.settle()
    else this.reloads(late, random)
  }

  /** Both sides answer at random up to turn `turn`, in a run that holds up to the first moment
   * from there on; then the page after the reload gets the battle as it stands. */
  private reloads(turn: number, random: () => number): void {
    this.foeAnswers()
    this.first = this.request('p1')
    while (this.turn < turn || (this.holding && this.waiting === undefined)) {
      if (this.sim.winner !== undefined) throw new Error(`no turn ${String(turn)} in this battle`)
      if (this.waiting !== undefined) this.foeChooses()
      else {
        const choice = pickChoice(this.request('p1'), random) ?? ''
        if (!this.sim.offer('p1', withoutId(choice))) this.sim.offer('p1', 'default')
      }
      this.foeAnswers()
    }
    this.fed = this.sim.messages.p1.length
    this.player.rejoin(this.room, this.sim.live.p1)
  }

  /** The foe answers each request it has, up to one that a run keeps back. */
  private foeAnswers(): void {
    while (this.sim.waitsFor('p2') && this.waiting === undefined) this.foeChooses()
    this.noteDisguise()
  }

  private foeChooses(): void {
    const choice = pickChoice(this.request('p2'), this.foe) ?? ''
    if (!this.sim.offer('p2', withoutId(choice))) this.sim.offer('p2', 'default')
    this.noteDisguise()
  }

  /** The foe answers, then the page takes the messages that came. */
  private settle(): void {
    this.foeAnswers()
    const { p1 } = this.sim.messages
    while (this.fed < p1.length) {
      const text = p1[this.fed] ?? ''
      this.fed += 1
      this.player.receive(this.room, text)
    }
  }
}
