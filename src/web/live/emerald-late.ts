// The start of a battle that is past turn 1 when Emerald comes to it (#260), as after a reload of the
// Showdown tab, or with a game file that came turns later. The stream begins at the battle's first
// request for a move: the one the page heard, the one it kept before the reload (first-kept.ts), or
// the one the log gives back (../../live/first-request.ts). From there it goes to the newest turn
// (../../gen3/live-late.ts), which the game plays out of sight. While the game has not started, each
// message moves that turn on; the turns after the start play in sight.
import type { LiveStream } from '../../gen3/live'
import { type LatePart, lateLive } from '../../gen3/live-late'
import type { LiveScripts, PosedScript } from '../../gen3/live-script'
import type { LiveBattle } from '../../live/battle'
import { firstBattle, headOf, isLate } from '../../live/first-request'
import { buildBattleScript } from '../../script/build'
import { checkPlays, type Starter, startLive } from './emerald-start'
import { EMERALD } from './emerald-words'
import type { FirstKept } from './first-kept'

/** The line while the game lacks its first part or the dump's module, as `missing` says; `game`
 * whether it has the module. In a battle past turn 1 the player can give the file alone, and a
 * request for the other player brings no part. */
export function missingLine(battle: LiveBattle, missing: 'part' | 'game', game: boolean): string {
  const late = isLate(battle)
  if (missing === 'game' || (late && !game)) return EMERALD.noDump
  return late && battle.request?.requestType === 'wait' ? EMERALD.waitsLate : EMERALD.waiting
}

/** A battle as it came late, in its room. */
export interface Late {
  readonly battle: LiveBattle
  readonly room: string
}

/** What a late start reads beside the battle. */
interface LateDeps extends Starter {
  readonly kept?: FirstKept | undefined
}

/** The stream at the battle's first request for a move, which nobody plays, or nothing while no
 * request lists the player's party. Throws by name on a battle that Emerald does not play, and where
 * nobody can tell the first request. */
function begun(
  { battle, room }: Late,
  { kept, start }: LateDeps,
  scripts: LiveScripts,
): LiveStream | undefined {
  const { log, player, request } = battle
  if (player === undefined || request?.side === undefined) return undefined
  if (start === undefined) checkPlays(buildBattleScript(headOf(log), player), room)
  const first = firstBattle(battle, kept?.read(room).first)
  scripts.begin(first)
  return (start ?? startLive)(first, room)?.stream
}

export class LateStart {
  /** The stream at the first request, once it is known. */
  private first: LiveStream | undefined
  private readonly deps: LateDeps
  private readonly scripts: LiveScripts

  constructor(deps: LateDeps, scripts: LiveScripts) {
    this.deps = deps
    this.scripts = scripts
  }

  /** The page heard the battle's first request, and `stream` starts there. */
  heard(stream: LiveStream): void {
    this.first ??= stream
  }

  /** The part that starts the game at the battle's newest turn, with its script; nothing while the
   * foe decides, and while the log leaves open who came in. */
  part(late: Late): { readonly part: LatePart; readonly script: PosedScript } | undefined {
    this.first ??= begun(late, this.deps, this.scripts)
    if (this.first === undefined) return undefined
    const script = this.scripts.at(late.battle)
    const part = script && lateLive(this.first, script, late.battle.request)
    return part && { part, script }
  }
}
