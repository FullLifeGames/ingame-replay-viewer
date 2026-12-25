// The near side of the module's live double (scripts/wasm-live.ts, #251): its picks
// (wasm-live-double-picks.ts) and the scenes its run must hold, each with the turn it came first.
// A scene of a pick counts once the simulator took the choice; the Bag, the locked move and B count
// as their menu opens, since none of them reaches the simulator.
import { Dex } from '@pkmn/dex'
import type { Protocol } from '@pkmn/protocol'

import type { AskedMenu, MenuAct, NearSide } from './wasm-live-battle.ts'
import { DoublePicker } from './wasm-live-double-picks.ts'

const SCENES = [
  'foeTarget',
  'allyTarget',
  'spread',
  'switchLeft',
  'switchRight',
  'forcedOne',
  'forcedTwo',
  'back',
  'teraRight',
  'bag',
  'locked',
] as const

type Scene = (typeof SCENES)[number]

const SPREAD = new Set(['allAdjacent', 'allAdjacentFoes'])

/** The side a move's words aim at, where they name a target (`move 2 -1`). */
function targetScenes(words: string): Scene[] {
  const target = Number(words.split(' ')[2])
  if (target > 0) return ['foeTarget']
  return target < 0 ? ['allyTarget'] : []
}

/** The scenes of a move's words: a spread move by the Dex, a target by its side, and the right
 * place's Tera. */
function moveScenes(words: string, place: number, request: Protocol.MoveRequest): Scene[] {
  const number = Number(words.split(' ')[1])
  const move = request.active[place]?.moves[number - 1]?.id ?? ''
  const scenes: Scene[] = SPREAD.has(Dex.moves.get(move).target) ? ['spread'] : []
  scenes.push(...targetScenes(words))
  if (place === 1 && words.endsWith('terastallize')) scenes.push('teraRight')
  return scenes
}

/** The scenes of one place's words in a turn's choice, such as `move 2 -1 terastallize`. */
function turnScenes(words: string, place: number, request: Protocol.MoveRequest): Scene[] {
  if (words.startsWith('switch')) return [place === 0 ? 'switchLeft' : 'switchRight']
  return words.startsWith('move') ? moveScenes(words, place, request) : []
}

/** One forced place, or two that both send a Pokémon in. */
function forcedScenes(words: readonly string[], request: Protocol.SwitchRequest): Scene[] {
  const forced = request.forceSwitch.filter(Boolean).length
  const sent = words.filter((word) => word.startsWith('switch')).length
  if (forced === 1) return ['forcedOne']
  return sent === 2 ? ['forcedTwo'] : []
}

/** The scenes that `choice`, without its request ID or with it, holds for `request`. */
export function scenesOf(choice: string, request: Protocol.Request): Scene[] {
  const words = (choice.split('|')[0] ?? '').split(', ')
  if (request.requestType === 'switch') return forcedScenes(words, request)
  if (request.requestType !== 'move') return []
  return words.flatMap((word, place) => turnScenes(word, place, request))
}

export class DoubleSide implements NearSide {
  readonly scenes = Object.fromEntries(SCENES.map((scene) => [scene, 0])) as Record<Scene, number>
  readonly when: Partial<Record<Scene, number>> = {}
  private readonly picker: DoublePicker

  constructor(random: () => number) {
    this.picker = new DoublePicker(random)
  }

  act(menu: AskedMenu): MenuAct {
    const act = this.picker.act(menu)
    const { kind } = act
    if (kind === 'bag' || kind === 'locked' || kind === 'back') this.count(kind, menu.turn)
    return act
  }

  took(choice: string, request: Protocol.Request, turn: number): void {
    for (const scene of scenesOf(choice, request)) this.count(scene, turn)
  }

  private count(scene: Scene, turn: number): void {
    this.scenes[scene] += 1
    this.when[scene] ??= turn
  }
}
