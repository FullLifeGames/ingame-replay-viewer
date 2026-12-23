// The words of the panel beside the game on the Gen 5 page (#220): both players with their
// ratings, the far one first as the game shows it at the top, and the turn the game has reached.
// The words are those of Emerald's panel (src/web/sides.ts, turn-lines.ts). No DOM:
// not-shown-view.ts writes the lines.
import type { ReplayProgress } from '../../gen5/hook.ts'
import { sideLine } from '../sides.ts'
import { goingText, turnLine } from '../turn-lines.ts'
import type { Picked } from './replay-pick.ts'

export interface PanelLines {
  readonly far: string
  readonly near: string
  readonly turn: string
}

/** The turn of the progress when it plays this pick, or the turn a jump goes to: empty before the
 * battle's first menu. */
function turnOf({ choice, near }: Picked, progress: ReplayProgress | undefined): string {
  if (progress?.replay !== choice.id || progress.near !== near) return ''
  if (progress.going !== undefined) return goingText(progress.going)
  return progress.turn < 1 ? '' : turnLine(progress.turn)
}

/** The panel's lines, or undefined where the page shows none: no replay, or live play. */
export function panelLines(
  picked: Picked | undefined,
  progress: ReplayProgress | undefined,
  live: boolean,
): PanelLines | undefined {
  if (picked === undefined || live) return undefined
  const { players, ratings } = picked.loaded
  return {
    far: sideLine('far', players.far, ratings?.far),
    near: sideLine('near', players.near, ratings?.near),
    turn: turnOf(picked, progress),
  }
}
