// The near side of the module's live single (scripts/wasm-live.ts, #194): its picks
// (wasm-live-acts.ts) and the scenes its run must hold, counted as a menu opens or the simulator
// takes a choice.
import type { Protocol } from '@pkmn/protocol'

import { asksRevival } from '../src/live/revival.ts'
import { type NearAct, NearActor } from './wasm-live-acts.ts'
import type { AskedMenu, NearSide } from './wasm-live-battle.ts'
import { isGmax } from './wasm-live-gimmick-picks.ts'

/** What the near side did, counted as the simulator took it or a menu ended. */
type Scenes = Record<
  | 'moves'
  | 'switches'
  /** Switches from the list that a faint or U-turn opened. */
  | 'forced'
  | 'teras'
  /** The Bag, which the page answers with its line. */
  | 'bag'
  /** A move the Choice Band locks, which the page answers with its line. */
  | 'locked'
  /** A pick Showdown refused. */
  | 'refused',
  number
> & {
  /** A Pokémon revived from the list for reviving, counted in a run with Revival Blessing. */
  revived?: number
  /** A G-Max Move picked in the menu, counted where one came (#259). */
  gmaxMove?: number
}

/** Whether `choice` picks a G-Max Move: the Max Moves are the picks once Dynamax is on. */
function picksGmax(choice: string, request: Protocol.Request): boolean {
  const [kind, at, gimmick] = choice.split(' ')
  if (kind !== 'move' || request.requestType !== 'move') return false
  const [shown] = request.active
  const max = gimmick?.startsWith('max') === true || shown?.canDynamax !== true
  return max && isGmax(shown, Number(at) - 1)
}

export class SinglesSide implements NearSide {
  readonly scenes: Scenes
  private readonly actor: NearActor

  constructor(team: readonly string[], random: () => number, revival: boolean) {
    this.actor = new NearActor(team, random)
    this.scenes = {
      moves: 0,
      switches: 0,
      forced: 0,
      teras: 0,
      bag: 0,
      locked: 0,
      refused: 0,
      ...(revival ? { revived: 0 } : {}),
    }
  }

  act({ request }: AskedMenu): NearAct {
    const act = this.actor.act(request)
    if (act.kind === 'bag' || act.kind === 'locked') this.scenes[act.kind] += 1
    return act
  }

  refused(): void {
    this.scenes.refused += 1
  }

  took(choice: string, request: Protocol.Request): void {
    if (choice.startsWith('move')) this.scenes.moves += 1
    else if (asksRevival(request)) this.scenes.revived = (this.scenes.revived ?? 0) + 1
    else this.scenes[request.requestType === 'move' ? 'switches' : 'forced'] += 1
    if (choice.includes('terastallize')) this.scenes.teras += 1
    if (picksGmax(choice, request)) this.scenes.gmaxMove = (this.scenes.gmaxMove ?? 0) + 1
  }
}
