// Illusion's end (#146): ILLUSION_OFF puts the real mon at the disguise's position and morphs the
// sprite in place with B_ANIM_ILLUSION_OFF, as BattleScript_IllusionOff plays it
// (U/data/battle_scripts_1.s:4064-4073; U = .cache/rom/expansion at 79dd436). Its
// AnimTask_TransformMon draws the party mon's species (HandleSpeciesGfxDataChange,
// U/src/battle_gfx_sfx_util.c:890-987), so the frames before and after the op show two sprites.
import type { Stream } from '../src/gen3/stream/instructions.ts'

import { monAt } from './rom-shot-places.ts'
import type { Scene } from './rom-shot-scenes.ts'

// The first frame after the op shows no healthbox: the ROM hides it for that frame and redraws it
// then (#198, Replay_RedrawHealthbox). The next frame shows what lasts.
const SETTLED = 1

/** The sprite of the first disguise that ends: the real mon's in place of the disguise's. */
export function illusionScene(stream: Stream): Scene | undefined {
  const at = stream.instructions.findIndex((instruction) => instruction.op === 'illusionOff')
  const off = stream.instructions[at]
  if (off?.op !== 'illusionOff') return undefined
  const name = 'illusion-off'
  const before = `${name}-before`
  return {
    name,
    shots: [
      { name: before, done: at, frames: 0 },
      { name, done: at + 1, frames: SETTLED },
    ],
    check: { probe: 'differs', before, after: name, region: monAt(stream, off.side) },
  }
}
