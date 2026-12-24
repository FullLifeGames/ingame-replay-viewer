// Where live play on the Gen 5 page stands (#177), for the page's own hook: the run in hand, and
// the phase that the hook reports with the open menu and its request.
import type { Protocol } from '@pkmn/protocol'

import type { Gen5Block } from '../../gen5/backend/replay.ts'
import type { LiveProgress, RunPlan } from '../../gen5/hook.ts'
import { menuOf } from '../../gen5/live-round.ts'

/** The run in hand: the entry, a round, or a close; a menu's request and the log it stood on,
 * for the entry the battle's as the entry began. */
export interface Running {
  kind: 'entry' | 'round' | 'close'
  plan: RunPlan
  /** The log's blocks a round plays. */
  blocks?: readonly Gen5Block[]
  request?: Protocol.Request | undefined
  log: string
}

/** What the progress reads of the page's live play. */
interface Standing {
  readonly battle: { readonly builds: number }
  readonly files: unknown
  readonly begun: boolean
  readonly ended: boolean
  readonly stopped: string | undefined
  readonly running: Running | undefined
  /** Whether a run waits for the player's pick at its menu. */
  readonly atPick: (running: Running) => boolean
}

/** Where `player` stands once the entry ended: at a menu, or playing blocks. */
function playing(player: Standing, builds: number): LiveProgress {
  const { running } = player
  const request = running?.request
  if (running === undefined || request === undefined || !player.atPick(running)) {
    return { phase: 'playing', builds }
  }
  const menu = menuOf(request)
  return { phase: 'menu', builds, rqid: request.rqid, ...(menu && { menu }) }
}

/** Where `player` stands. */
export function progressOf(player: Standing): LiveProgress {
  const { stopped, running } = player
  const { builds } = player.battle
  if (stopped !== undefined) return { phase: 'stopped', stopped, builds }
  if (player.ended) return { phase: 'ended', builds }
  if (player.files === undefined) return { phase: 'loading', builds }
  if (!player.begun) return { phase: 'waiting', builds }
  if (running?.kind === 'entry') return { phase: 'entry', builds }
  return playing(player, builds)
}
