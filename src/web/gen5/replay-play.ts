// What the Gen 5 page's player reads before and while it plays (#111): the address's refusals and
// frame count, what it holds once a replay is loaded, and the blocks begun at each step of a plan.
import type { RunPlan } from '../../gen5/hook.ts'
import type { Bw2Numbers } from '../../gen5/bw2-numbers.ts'
import { saveName, saveQueryProblem } from '../../gen5/save-file.ts'
import type { Player } from '../../script/types.ts'
import type { LoadedReplay } from './replay-load.ts'
import type { ReplayChoice } from './replay-player.ts'
import { everyRefused, SAVE_REFUSED } from './replay-words.ts'

/** The address's `?every=`: undefined without one, the number of frames, or the refusal. */
function everyOf(search: string): number | undefined | { problem: string } {
  const value = new URLSearchParams(search).get('every')
  if (value === null) return undefined
  return /^[1-9]\d*$/.test(value) ? Number(value) : { problem: everyRefused(value) }
}

/** The address's frame count, or why a replay does not start from this address. */
export function addressOf(search: string): { every: number | undefined } | { problem: string } {
  if (saveName(search) !== undefined || saveQueryProblem(search) !== undefined) {
    return { problem: SAVE_REFUSED }
  }
  const every = everyOf(search)
  return typeof every === 'object' ? every : { every }
}

/** What a play needs once the replay is loaded. */
export interface Loaded extends LoadedReplay {
  choice: ReplayChoice
  numbers: Bw2Numbers
  every: number | undefined
  /** The player on the near side. */
  near: Player
}

/** The blocks begun at each step of the play, and each block by its name; a jump's run has
 * `before` blocks behind it at its start. */
export function blockIndex(plan: RunPlan, loaded: Loaded, before = 0) {
  const byName = new Map(loaded.replay.blocks.map((block) => [block.name, block]))
  let begun = before
  const begunAt = plan.steps.map((step) => {
    if (step.kind === 'write' && byName.has(step.name)) begun += 1
    return begun
  })
  return { byName, begunAt }
}
