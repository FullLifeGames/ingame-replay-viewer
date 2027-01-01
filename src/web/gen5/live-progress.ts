// Where live play on the Gen 5 page stands (#177), for the page's own hook: the run in hand, and
// the phase that the hook reports with the open menu and its request. What the player asks of the
// run in hand stands here too: whether it waits at its menu, and whether the battle moved on.
import type { Protocol } from '@pkmn/protocol'

import type { Gen5Block } from '../../gen5/backend/replay.ts'
import type { LiveProgress, RunPlan, RunReport } from '../../gen5/hook.ts'
import type { CopiedMoves } from '../../gen5/live-moves.ts'
import { pickStep } from '../../gen5/live-plan.ts'
import { menuOf } from '../../gen5/live-round.ts'
import type { LiveBattle } from '../../live/battle.ts'

/** The run in hand: the entry, a round, a close, the skip to the newest turn of a battle the page
 * came late to, or a change of the scenery; a menu's request and the log it stood on, for the entry
 * the battle's first. */
export interface Running {
  kind: 'entry' | 'round' | 'close' | 'catch-up' | 'scenery'
  /** A change of the scenery with the client idle and every block played, so the game stands still
   * as it did before. */
  quiet?: boolean
  plan: RunPlan
  /** The log's blocks a round plays. */
  blocks?: readonly Gen5Block[]
  request?: Protocol.Request | undefined
  /** The moves that the Pokémon in place had copied as the entry began (#241). */
  copies?: readonly CopiedMoves[]
  log: string
}

/** `running`, its menu's request replaced by the battle's new one for the same decision: Showdown
 * sends one after it refused a choice, and the log stays as it was. */
export function renewed(
  running: Running,
  { request, log }: Pick<LiveBattle, 'log' | 'request'>,
): Running {
  const asked = running.request
  if (asked === undefined || request === undefined || log !== running.log) return running
  if (menuOf(request) === menuOf(asked)) running.request = request
  return running
}

/** Whether the run waits for the player's pick at its menu. */
export function isAtPick({ plan }: Running, report: RunReport): boolean {
  const at = pickStep(plan)
  return at !== undefined && report.status === 'running' && report.step >= at
}

/** Whether the open menu's battle moved on: the Showdown tab answered first. */
export const isOutrun = (
  { request, log }: Running,
  now: Pick<LiveBattle, 'log' | 'request'>,
): boolean => now.log !== log || now.request?.rqid !== request?.rqid

/** What the progress reads of the page's live play. */
interface Standing {
  readonly battle: {
    readonly builds: number
    readonly battle: Pick<LiveBattle, 'log' | 'request'>
  }
  readonly files: unknown
  readonly scenery: { readonly stands: string | undefined }
  /** Whether the cover of the picture walk is up. */
  readonly pictures: { readonly covers: boolean }
  readonly begun: boolean
  readonly ended: boolean
  readonly stopped: string | undefined
  readonly running: Running | undefined
  readonly going: number | undefined
  /** Whether the battle that the page read stands before turn 1. */
  readonly preview: boolean
  /** Whether a run waits for the player's pick at its menu. */
  readonly atPick: (running: Running) => boolean
}

/** Whether the game stands still while the other player picks a Pokémon (#267): the battle runs,
 * no run is in hand, and the open request asks the player to wait. So the game has played all it
 * has, and a knock-out is over before anything says what follows. A change of the scenery between
 * two turns counts as no run while the battle's log stands as it began (#273). */
export function waitsForPick(player: Standing): boolean {
  const { stopped, ended, begun, running, going, battle } = player
  const still = running?.quiet === true && running.log === battle.battle.log
  const free = (running === undefined || still) && going === undefined
  const runs = begun && !ended && stopped === undefined
  return runs && free && battle.battle.request?.requestType === 'wait'
}

/** The menu that a change of the scenery holds for its frames, or the picture walk from its cover
 * on, while its request still waits for the pick: the page's lines ask for the pick all the same
 * (#273). */
function heldMenu({ running, pictures, atPick, battle: { battle } }: Standing) {
  if (running?.request === undefined) return {}
  // Under the walk's cover a run other than a change holds the menu only once it waits there: a
  // round is queued before the cover goes, and its menu has yet to come.
  if (running.kind !== 'scenery' && !(pictures.covers && atPick(running))) return {}
  const menu = isOutrun(running, battle) ? undefined : menuOf(running.request)
  return menu === undefined ? {} : { menu }
}

/** Where `player` stands once the entry ended: at a menu that takes a pick, or playing blocks. */
function playing(player: Standing, builds: number): LiveProgress {
  const { running } = player
  const request = running?.request
  const open = running !== undefined && player.atPick(running) && !player.pictures.covers
  if (request === undefined || !open) return { phase: 'playing', builds, ...heldMenu(player) }
  const menu = menuOf(request)
  return { phase: 'menu', builds, rqid: request.rqid, ...(menu && { menu }) }
}

/** Where `player` stands. */
export function progressOf(player: Standing): LiveProgress {
  const { running, going } = player
  const pressing = running?.plan.steps.some((step) => step.kind === 'press')
  return {
    ...phaseOf(player),
    ...(pressing && { pressing }),
    ...(player.pictures.covers && { pictures: true }),
    ...(going !== undefined && { going }),
    ...(waitsForPick(player) && { waits: true }),
    ...sceneryOf(player),
  }
}

/** The scenery that stands, and whether a change to it is still on its way. */
function sceneryOf(player: Standing): Pick<LiveProgress, 'scenery' | 'changing'> {
  const { running, stopped } = player
  const scenery = player.scenery.stands
  const changing = stopped === undefined && running?.kind === 'scenery' && !player.atPick(running)
  return { ...(scenery !== undefined && { scenery }), ...(changing && { changing }) }
}

function phaseOf(player: Standing): LiveProgress {
  const { stopped, running } = player
  const { builds } = player.battle
  if (stopped !== undefined) return { phase: 'stopped', stopped, builds }
  if (player.ended) return { phase: 'ended', builds }
  if (player.files === undefined) return { phase: 'loading', builds }
  if (!player.begun) return { phase: 'waiting', builds, ...(player.preview && { preview: true }) }
  if (running?.kind === 'entry') return { phase: 'entry', builds }
  return playing(player, builds)
}
