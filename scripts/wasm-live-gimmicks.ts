// The near side of a module run of the gimmicks (scripts/wasm-live.ts, #252), a single or a double:
// its picks (wasm-live-gimmick-picks.ts) and the scenes its run must hold, each with the turn it came
// first. A scene of a pick counts once the simulator took the choice; the Z view left with B counts
// as its menu opens, since it reaches no simulator.
import { Dex } from '@pkmn/dex'
import type { Protocol } from '@pkmn/protocol'

import { NearActor } from './wasm-live-acts.ts'
import type { AskedMenu, MenuAct, NearSide } from './wasm-live-battle.ts'
import { DoublePicker, reachable } from './wasm-live-double-picks.ts'
import {
  gimmickPick,
  type GimmickScene,
  isGmax,
  type Lacking,
  zScene,
} from './wasm-live-gimmick-picks.ts'

/** What a run of the gimmicks counts. */
export interface Gimmicks {
  readonly scenes: readonly GimmickScene[]
  /** The species that the run Dynamaxes. */
  readonly holder?: string
}

const WORDS: Readonly<Record<string, GimmickScene>> = {
  mega: 'mega',
  ultra: 'ultra',
  terastallize: 'tera',
  max: 'dynamax',
}
const ZMOVE = 'zmove'
/** The scenes of the turns after a Dynamax, in order. */
const LATER = ['secondTurn', 'thirdTurn'] as const

/** A move word of a choice, such as `move 2 -1 zmove`, at its place. */
interface MoveWord {
  readonly slot: number
  readonly gimmick: string | undefined
  readonly place: number
}

function moveWords(choice: string): MoveWord[] {
  const words = (choice.split('|')[0] ?? '').split(', ')
  return words.flatMap((word, place) => {
    const [kind, number, ...rest] = word.split(' ')
    if (kind !== 'move') return []
    const gimmick = rest.find((each) => each === ZMOVE || Object.hasOwn(WORDS, each))
    return [{ slot: Number(number) - 1, gimmick, place }]
  })
}

/** The scenes that a run counts, and what it still lacks. */
export class GimmickBook implements Lacking {
  readonly scenes: Partial<Record<GimmickScene, number>>
  readonly when: Partial<Record<GimmickScene, number>> = {}
  readonly holder: string | undefined
  private later = 0

  constructor({ scenes, holder }: Gimmicks) {
    this.scenes = Object.fromEntries(scenes.map((scene) => [scene, 0]))
    this.holder = holder
  }

  wants(scene: GimmickScene): boolean {
    return this.scenes[scene] === 0
  }

  count(scene: GimmickScene, turn: number): void {
    const before = this.scenes[scene]
    if (before === undefined) return
    this.scenes[scene] = before + 1
    this.when[scene] ??= turn
  }

  /** Counts what a choice that the simulator took holds. */
  took(choice: string, request: Protocol.Request, turn: number): void {
    if (request.requestType !== 'move') return
    const moves = moveWords(choice)
    for (const move of moves) this.move(move, request, turn)
    if (moves.filter(({ gimmick }) => gimmick !== undefined).length > 1) {
      this.count('bothPlaces', turn)
    }
  }

  private move(word: MoveWord, request: Protocol.MoveRequest, turn: number): void {
    const { slot, gimmick, place } = word
    const shown = request.active[place]
    this.switched(gimmick, Dex.moves.get(shown?.moves[slot]?.id ?? '').id, turn)
    const running = shown?.maxMoves !== undefined && shown.canDynamax !== true
    if (running) this.afterDynamax(turn)
    if ((running || gimmick === 'max') && isGmax(shown, slot)) this.count('gmaxMove', turn)
  }

  /** The scene of the gimmick that a word names, with the move's kind for a Z-Move. */
  private switched(gimmick: string | undefined, move: string, turn: number): void {
    if (gimmick === ZMOVE) this.count(zScene(move), turn)
    else if (gimmick !== undefined) this.count(WORDS[gimmick] as GimmickScene, turn)
  }

  /** A Max Move on a turn after the Dynamax, which the choice says no word for. */
  private afterDynamax(turn: number): void {
    const scene = LATER[this.later]
    if (scene === undefined) return
    this.later += 1
    this.count(scene, turn)
  }
}

/** A single's near side. */
export class GimmickSingles implements NearSide {
  private readonly book: GimmickBook
  private readonly actor: NearActor

  constructor(gimmicks: Gimmicks, team: readonly string[], random: () => number) {
    const book = new GimmickBook(gimmicks)
    this.book = book
    this.actor = new NearActor(team, random, (request) => {
      if (request.requestType !== 'move') return undefined
      const menu = { request, place: 0, picks: [], reachable: () => true }
      const { pick, out } = gimmickPick(menu, book, random)
      return { ...pick, out }
    })
  }

  get scenes() {
    return this.book.scenes
  }

  get when() {
    return this.book.when
  }

  act({ request, turn }: AskedMenu): MenuAct {
    const act = this.actor.act(request)
    if (act.out) this.book.count('zOut', turn)
    return act
  }

  took(choice: string, request: Protocol.Request, turn: number): void {
    this.book.took(choice, request, turn)
  }
}

/** A double's near side, a menu for each Pokémon. */
export class GimmickDoubles implements NearSide {
  private readonly book: GimmickBook
  private readonly picker: DoublePicker

  constructor(gimmicks: Gimmicks, random: () => number) {
    const book = new GimmickBook(gimmicks)
    this.book = book
    this.picker = new DoublePicker(random, (at) => {
      const { request } = at
      if (request.requestType !== 'move') return undefined
      const menu = { ...at, request, reachable: reachable.bind(undefined, at) }
      return gimmickPick(menu, book, random)
    })
  }

  get scenes() {
    return this.book.scenes
  }

  get when() {
    return this.book.when
  }

  act(menu: AskedMenu): MenuAct {
    const act = this.picker.act(menu)
    if (act.out) this.book.count('zOut', menu.turn)
    return act
  }

  took(choice: string, request: Protocol.Request, turn: number): void {
    this.book.took(choice, request, turn)
  }
}
