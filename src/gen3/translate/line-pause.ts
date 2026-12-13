// The short pause before a block line (#198): the pinned expansion's scripts of the three terrains'
// blocks stand `pause B_WAIT_TIME_SHORT` right before the line they print
// (`BattleScript_ElectricTerrainPrevents`, `BattleScript_MistyTerrainPrevents`,
// `BattleScript_MoveUsedPsychicTerrainPrevents`; Yawn's end says its block through
// `BattleScript_TerrainPrevents`, which pauses the same). The stream writes PAUSE short with lead 0
// before such a line, as the Disguise pop-up writes its long one: no pop-up stands inside. The
// game prints 32 frames after the pause starts and the stream 33 by the interpreter's count
// (`Replay_Wait`, then the next op's own frame), the one frame #198's record holds. High Jump
// Kick's crash has no pause before its line in the pinned script (`BattleScript_RecoilIfMiss`), and
// the stream writes none.
// `scripts/gen3-line-pauses.test.ts` holds each row to the pinned tree.
import { toID } from '@pkmn/dex'

import type { Effect } from '../../script/types'
import type { Wait } from '../stream/instructions'
import type { Context } from './context'

export interface LinePause {
  /** The block's effect: the terrain's id as the log names it. */
  readonly effect: string
  /** The battle script's label in `data/battle_scripts_1.s`. */
  readonly script: string
  /** The script's instruction that prints the line, as the file writes it. */
  readonly print: string
  readonly wait: Wait
}

export const LINE_PAUSES: readonly LinePause[] = [
  {
    effect: 'electricterrain',
    script: 'BattleScript_ElectricTerrainPrevents',
    print: 'printstring STRINGID_ELECTRICTERRAINPREVENTS',
    wait: 'short',
  },
  {
    effect: 'mistyterrain',
    script: 'BattleScript_MistyTerrainPrevents',
    print: 'printstring STRINGID_MISTYTERRAINPREVENTS',
    wait: 'short',
  },
  {
    effect: 'psychicterrain',
    script: 'BattleScript_MoveUsedPsychicTerrainPrevents',
    print: 'printstring STRINGID_PSYCHICTERRAINPREVENTS',
    wait: 'short',
  },
]

/** Yawn's end names the block by a table of lines; its script pauses before the print as well. */
export const YAWN_END_BLOCK = {
  script: 'BattleScript_TerrainPrevents',
  print: 'printfromtable gTerrainPreventsStringIds',
} as const

/** A line whose script prints it with no pause before: the crash of a missed High Jump Kick. */
export const UNPAUSED_LINES = [
  { script: 'BattleScript_RecoilIfMiss', print: 'printstring STRINGID_PKMNCRASHED' },
] as const

/** Writes the pause before the block line of `effect`, if its script pauses before its line. */
export function pauseBefore(effect: Effect, line: number, ctx: Context): void {
  const row = LINE_PAUSES.find((each) => each.effect === toID(effect.name))
  if (row !== undefined) ctx.emit(line, { op: 'pause', wait: row.wait, lead: 0 })
}
