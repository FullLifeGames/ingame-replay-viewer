// The first terrain a move or an ability starts (#146): TERRAIN sets it, and after its line an ANIM
// fades the battle background to the terrain's (src/gen3/translate/terrain.ts). The fade
// (gBattleAnimGeneral_RestoreBg, U/data/battle_anim_scripts.s:28961-28964; U = .cache/rom/expansion
// at 79dd436) ends when its background has faded in, so the frame after the ANIM shows the
// terrain's background in place of the battle's.
import type { Instruction, Stream, Terrain } from '../src/gen3/stream/instructions.ts'

import { skyOf } from './rom-shot-places.ts'
import type { Scene } from './rom-shot-scenes.ts'

/**
 * Where the fade after the first start of `terrain`, or of any terrain, stands: the first ANIM
 * `restoreBg` after a TERRAIN that sets it, with no other TERRAIN between. -1 when there is none.
 */
export function terrainFadeAt(instructions: readonly Instruction[], terrain?: Terrain): number {
  let set: Terrain = 'none'
  for (const [at, instruction] of instructions.entries()) {
    if (instruction.op === 'terrain') set = instruction.terrain
    const fade = instruction.op === 'anim' && instruction.anim === 'restoreBg'
    if (fade && set !== 'none' && (terrain === undefined || terrain === set)) return at
  }
  return -1
}

/**
 * Whether the battle background is a terrain's when the stream ends: the last ANIM `restoreBg`
 * faded to a terrain the TERRAIN before it set, not back to the battle's after a TERRAIN none.
 */
export function terrainShownAtEnd(instructions: readonly Instruction[]): boolean {
  let set: Terrain = 'none'
  let shown = false
  for (const instruction of instructions) {
    if (instruction.op === 'terrain') set = instruction.terrain
    if (instruction.op === 'anim' && instruction.anim === 'restoreBg') shown = set !== 'none'
  }
  return shown
}

/** The sky on the frame before the first terrain's fade and on the frame after it. */
export function terrainScene(stream: Stream): Scene | undefined {
  const at = terrainFadeAt(stream.instructions)
  if (at < 0) return undefined
  const before = 'first-terrain-before'
  const name = 'first-terrain'
  return {
    name,
    shots: [
      { name: before, done: at, frames: 0 },
      { name, done: at + 1, frames: 0 },
    ],
    check: { probe: 'differs', before, after: name, region: skyOf(stream) },
  }
}
