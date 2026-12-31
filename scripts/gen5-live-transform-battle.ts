// The simulated battle of the live run of copied moves and the Choice lock (#241, `--transform`): a
// single of @pkmn/sim in the Gen 5 custom game, whose two players play the steps of
// gen5-live-transform-acts.ts, one a turn. Beside it the battle is followed as the Gen 5 page follows
// it, which gives what a menu must hold: the front's moves by Showdown's request and the rows of the
// list beside the game. gen5-live-transform-dry.ts plays it without the emulator. Pure: no DOM;
// scripts/gen5-live.ts loads it through Vite's module runner, as src/script/ needs it.
import type { Protocol } from '@pkmn/protocol'
import type { PokemonSet } from '@pkmn/sim'

import { LIVE_TEAMS, type LiveGame, setOf } from '../src/gen5/backend/live-testing.ts'
import type { MenuModel } from '../src/gen5/backend/menu-testing.ts'
import { baseSpecie } from '../src/gen5/backend/names.ts'
import type { ReplayNumbers } from '../src/gen5/backend/replay.ts'
import { isStruggle } from '../src/gen5/live-moves.ts'
import { menuOf, moveNum } from '../src/gen5/live-round.ts'
import type { Player } from '../src/script/types.ts'
import { FollowedMenu } from '../src/web/gen5/live-copies-testing.ts'
import { LiveFollow } from '../src/web/gen5/live-follow.ts'
import { LiveList } from '../src/web/gen5/live-rows.ts'
import type { RowParts } from '../src/web/not-shown-list.ts'
import type { NotShownList } from '../src/web/not-shown-parts.ts'
import { moveChoice } from './gen5-live-bars-battle.ts'
import type { HeldMove } from './gen5-live-page.ts'
import type { ClientWant, Listed } from './gen5-live-transform-verdict.ts'
import { RunBase } from './gen5-live-run.ts'
import {
  type Step,
  STEPS,
  type TransformAct,
  transformAct,
  type TransformScene,
  TRANSFORM_SCENES,
} from './gen5-live-transform-acts.ts'

export { type TransformAct, type TransformScene, TRANSFORM_SCENES }

/** The scenes the run must show, under the name the shared plays read. */
export const SCENES = TRANSFORM_SCENES

/** The seed of the live run, which the dry mode's spec checks for every scene. */
export const TRANSFORM_SEED = 4

/** The room the live run's battle plays in. */
export const LIVE_ROOM = 'battle-gen5customgame-1'

const NONE = { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 }
const bulky = { ...NONE, hp: 252, def: 4 }
const held = (ability: string, item = 'Leftovers') => ({ item, ability, evs: bulky })

/** The PP that Mew's Splash starts with: its three uses before the menu of the game's Struggle. */
const SPLASH_PP = 3

/** The near team: the Ditto that leads, the Mew with the Scarf, the Blissey with Mimic, and three of
 * the specs' team behind them. */
const NEAR: PokemonSet[] = [
  setOf('Ditto', ['Transform'], held('Imposter')),
  setOf('Mew', ['Transform', 'Psychic', 'Splash', 'Soft-Boiled'], {
    ...held('Synchronize', 'Choice Scarf'),
  }),
  setOf('Blissey', ['Mimic', 'Splash', 'Soft-Boiled', 'Seismic Toss'], held('Natural Cure')),
  ...LIVE_TEAMS.p1.filter((set) => !['Ditto', 'Mew', 'Blissey'].includes(set.species)).slice(0, 3),
]

/** The far team: the Blissey that Ditto copies, the Snorlax with Encore and Magic Room, the Ditto
 * that comes in late, and three of the specs' team. */
const FAR: PokemonSet[] = [
  setOf('Blissey', ['Taunt', 'Disable', 'Torment', 'Seismic Toss'], held('Prankster')),
  setOf('Snorlax', ['Encore', 'Magic Room', 'Soft-Boiled', 'Recover'], held('Prankster')),
  setOf('Ditto', ['Transform'], held('Imposter')),
  ...LIVE_TEAMS.p2
    .filter((set) => !['Blissey', 'Snorlax', 'Ditto'].includes(set.species))
    .slice(0, 3),
]

/** What a run of this class plays: the two teams, the steps, and what it changes of the battle
 * before its first request. `--taunt` plays it with its own (gen5-live-taunt-battle.ts). */
export interface Plan<Scene extends string = string> {
  readonly teams: Readonly<Record<Player, PokemonSet[]>>
  readonly steps: readonly Step<Scene>[]
  readonly prepare?: (game: LiveGame) => void
}

/** The page hears no Team Preview request, as one that joins the battle late: Ditto's own moves
 * come from the page alone (src/live/own-copy.ts). And Mew's Splash starts with SPLASH_PP, before
 * any request lists it. */
function prepare({ messages, battle }: LiveGame): void {
  messages.p1.splice(
    0,
    messages.p1.length,
    ...messages.p1.filter((t) => !t.includes('"teamPreview"')),
  )
  const mew = battle.sides[0].pokemon.find(({ set }) => set.species === 'Mew')
  const splash = mew?.baseMoveSlots.find(({ id }) => id === 'splash')
  if (splash === undefined) throw new Error('the near team has no Mew with Splash')
  splash.pp = SPLASH_PP
}

export const TRANSFORM_PLAN: Plan<TransformScene> = {
  teams: { p1: NEAR, p2: FAR },
  steps: STEPS,
  prepare,
}

/** What the open menu must show, and what it was made from. */
export interface AtMenu {
  /** Black 2's menu as the page's commands and writes leave it (menu-testing.ts). */
  readonly model: MenuModel
  readonly follow: LiveFollow
  /** The front's mon ID, and its moves by Showdown's request. */
  readonly front: { readonly monId: number; readonly moves: readonly HeldMove[] }
  readonly list: Listed
  /** What the clients' copies of the near party and of the far front must be. */
  readonly clients: readonly (ClientWant & { readonly monId: number })[]
}

const textOf = ({ head, kind, rest }: RowParts): string => `${head}${kind}${rest}`

const listedOf = ({ heading, rows, apart }: NotShownList): Listed => ({
  heading,
  rows: rows.map(textOf),
  apart: (apart?.rows ?? []).map(textOf),
})

/** The front's moves as `request` lists them, in the Pokémon's own order; a list of Struggle alone
 * carries no PP, so `held`, the simulator's slots, give them. */
export function movesOf(request: Protocol.MoveRequest, held: readonly SimSlot[]): HeldMove[] {
  const shown = request.active[0]?.moves ?? []
  if (isStruggle(shown)) {
    return held.map(({ id, pp, maxpp }) => ({ move: numberOf(id), pp, maxPp: maxpp }))
  }
  return (request.side.pokemon[0]?.moves ?? []).map((id) => {
    const move = numberOf(id)
    const found = shown.find((one) => moveNum(one.id) === move)
    if (found === undefined || !('maxpp' in found)) {
      throw new Error(`request ${String(request.rqid)} gives ${id} no PP`)
    }
    return { move, pp: found.pp, maxPp: found.maxpp }
  })
}

/** A move slot of the simulator's Pokémon. */
interface SimSlot {
  readonly id: string
  readonly pp: number
  readonly maxpp: number
}

function numberOf(id: string): number {
  const found = moveNum(id)
  if (found === undefined) throw new Error(`no Gen 5 move ${id}`)
  return found
}

/** The list the page holds once it queued a round for `follow` (live-rows.ts). */
function listOf(follow: LiveFollow): Listed {
  let written: NotShownList | undefined
  const list = new LiveList((one) => {
    written = one
  })
  const plan = { steps: [], startFrame: 0, watch: [], stateMarks: [] }
  list.queued({ kind: 'round', plan, blocks: [], log: '' }, follow)
  if (written === undefined) throw new Error('the list was not written')
  return listedOf(written)
}

export class TransformRun extends RunBase<string> {
  private readonly follow = new LiveFollow()
  private menus: FollowedMenu | undefined
  private fed = 0
  private acted: number | undefined
  /** The step of the turn in hand. */
  private at = 0

  private readonly plan: Plan

  constructor(seed: number, plan: Plan) {
    super({ teams: plan.teams, seed, lead: 'team 1' }, LIVE_ROOM)
    this.plan = plan
    plan.prepare?.(this.game)
  }

  /** The near player's next act, after the far player's pick; undefined once every step played. */
  next(): TransformAct | undefined {
    this.pass()
    const step = this.plan.steps[this.at]
    if (step === undefined) return undefined
    while (this.farChoose(step.far)) this.game.battle.sendUpdates()
    const request = this.request()
    if (request === undefined || menuOf(request) === undefined) return undefined
    if (request.requestType !== 'move')
      throw new Error(`request ${String(request.rqid)} is no turn`)
    if (request.rqid === this.acted) throw new Error(`request ${String(request.rqid)} got its act`)
    this.acted = request.rqid
    return transformAct(request, step)
  }

  /** What the open menu must show. The first menu opens before the page plays a block, so its list
   * holds the rows before the first block alone. */
  menu(numbers: ReplayNumbers): AtMenu {
    for (const text of this.game.messages.p1.slice(this.fed)) {
      this.follow.receive(LIVE_ROOM, text)
      this.follow.follow(numbers)
    }
    this.fed = this.game.messages.p1.length
    const first = this.menus === undefined
    this.menus ??= new FollowedMenu(this.follow, numbers)
    const before = first ? listOf(this.follow) : undefined
    const model = this.menus.open()
    const { request } = this.follow.battle
    const [front] = this.follow.fronts(numbers)
    if (request?.requestType !== 'move' || front === undefined) {
      throw new Error('the page holds no turn to show')
    }
    return {
      model,
      follow: this.follow,
      front: {
        monId: front.monId,
        moves: movesOf(request, this.game.battle.sides[0].active[0]?.moveSlots ?? []),
      },
      list: before ?? listOf(this.follow),
      clients: this.clients(numbers, request),
    }
  }

  /** The clients' copies at the menu of `request`: each near Pokémon transformed where the
   * simulator's is, one that is not in front with its own moves, and the far front. */
  private clients(numbers: ReplayNumbers, request: Protocol.MoveRequest): AtMenu['clients'] {
    const { near, far } = this.orders(numbers)
    const [ours, theirs] = this.game.battle.sides
    const nearOnes = request.side.pokemon.map((mon, i) => {
      const species = baseSpecie(mon.speciesForme).name
      const found = ours.pokemon.find(({ set }) => set.species === mon.speciesForme)
      if (found === undefined) {
        throw new Error('the simulator has no near Pokémon of a member of the request')
      }
      const transformed = i === 0 && found.transformed
      const own = i === 0 ? undefined : mon.moves.map(numberOf)
      return { monId: near[i] ?? NaN, species, transformed, ...(own && { moves: own }) }
    })
    const foe = theirs.active[0]
    if (foe === undefined) throw new Error('the far side has no Pokémon in front')
    const farOne = {
      monId: far[0] ?? NaN,
      species: `the far ${foe.set.species}`,
      transformed: foe.transformed,
    }
    return [...nearOnes, farOne]
  }

  /** Passes over a step that waits once what it waits for is gone. */
  private pass(): void {
    const { steps } = this.plan
    for (let step = steps[this.at]; step?.while !== undefined; step = steps[this.at]) {
      const { volatiles } = this.game.battle.sides[0].active[0] ?? { volatiles: {} }
      if (step.while({ taunt: 'taunt' in volatiles, encore: 'encore' in volatiles })) return
      this.at += 1
    }
  }

  /** Hands the near player's `choice` to the simulator; false when it refused. A choice it takes
   * ends the step, unless the step waits. */
  send(choice: string): boolean {
    const taken = this.game.battle.choose('p1', choice)
    this.game.battle.sendUpdates()
    if (taken && this.plan.steps[this.at]?.while === undefined) this.at += 1
    return taken
  }

  /** The far player's pick when its open request has none yet: a switch, or a move by name. */
  private farChoose(pick: string): boolean {
    const { request } = this.game.live.p2
    const side = this.game.battle.sides[1]
    if (request?.requestType !== 'move' || side.isChoiceDone() || this.over()) return false
    const choice = pick.startsWith('switch') ? pick : moveChoice(request, pick)
    if (!this.game.battle.choose('p2', choice)) {
      throw new Error(`the far player's ${pick} at turn ${String(this.turn())} was refused`)
    }
    return true
  }

  /** The scenes the whole log shows: none, each scene is met at its step. */
  shown(): readonly string[] {
    return []
  }

  /** The scenes are those of the steps: the whole log adds none. */
  endScenes(): void {
    // Each scene is met at its step.
  }
}
