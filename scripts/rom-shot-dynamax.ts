// The first Dynamax and its end (#136). DYNAMAX plays BattleScript_DynamaxBegins from its return on:
// the mon goes back into its ball and comes out again, BattleLoadMonSpriteGfx tints its sprite
// toward red while the slot's gimmick is Dynamax, BS_UpdateDynamax's healthbox redraw puts the
// Dynamax mark in place of "Lv", and B_ANIM_DYNAMAX_GROWTH plays (U/data/battle_scripts_1.s:6204-6230,
// U/src/battle_gfx_sfx_util.c:677-685, UpdateLvlInHealthbox at U/src/battle_interface.c:875-895;
// U = .cache/rom/expansion at 79dd436). The growth doubles the sprite and shrinks it back within
// its animation (AnimTask_DynamaxGrowth, U/src/battle_anim_new.c:8737-8764), so the tint and the mark
// are what lasts. DYNAMAX_END clears the gimmick, redraws the healthbox and plays
// B_ANIM_FORM_CHANGE, whose AnimTask_TransformMon reloads the sprite without the tint
// (U/data/battle_scripts_1.s:6232-6245, U/src/battle_gfx_sfx_util.c:890-976).
import { sideOf } from '../src/gen3/stream/format.ts'
import type { Stream } from '../src/gen3/stream/instructions.ts'
import type { Side } from '../src/script/types.ts'

import { SCREEN } from './rom-shot-probes.ts'
import type { Region } from './rom-shot-probes.ts'
import type { Scene } from './rom-shot-scenes.ts'

function firstOf(stream: Stream, op: 'dynamax' | 'dynamaxEnd') {
  const at = stream.instructions.findIndex((instruction) => instruction.op === op)
  const found = stream.instructions[at]
  return found?.op === op ? { at, side: sideOf(found.side) } : undefined
}

// The frame before the op and the second frame after it. The growth (B_ANIM_DYNAMAX_GROWTH) and
// the form change (B_ANIM_FORM_CHANGE) stand outside the animations that hide the healthboxes
// (LaunchBattleAnimation, U/src/battle_anim.c:377-400), and the frames show both boxes through
// them. Inside DYNAMAX the mon's own box is gone during the return and the switch-in, and inside
// either op the sprite is mid-animation. On the first frame after the op the healthbox redraw may
// still be under way while the screen is drawn, as after MEGA_EVOLVE (scripts/rom-shot-mega.ts).
// The next frame shows what lasts.
const SETTLED = 1

function sceneAt(
  stream: Stream,
  op: 'dynamax' | 'dynamaxEnd',
  name: string,
  region: (side: Side) => Region,
): Scene | undefined {
  const found = firstOf(stream, op)
  if (found === undefined) return undefined
  const before = `${name}-before`
  return {
    name,
    shots: [
      { name: before, done: found.at, frames: 0 },
      { name, done: found.at + 1, frames: SETTLED },
    ],
    check: { probe: 'differs', before, after: name, region: region(found.side) },
  }
}

/** The healthbox of the first Dynamax: the Dynamax mark in place of "Lv" after the op. */
export function dynamaxScene(stream: Stream): Scene | undefined {
  return sceneAt(stream, 'dynamax', 'first-dynamax', (side) => SCREEN.healthbox[side])
}

/** The sprite of the first Dynamax: tinted toward red after the op. */
export function dynamaxSpriteScene(stream: Stream): Scene | undefined {
  return sceneAt(stream, 'dynamax', 'first-dynamax-sprite', (side) => SCREEN.mon[side])
}

/** The sprite at the first Dynamax's end: the tint gone after the op. */
export function dynamaxEndScene(stream: Stream): Scene | undefined {
  return sceneAt(stream, 'dynamaxEnd', 'first-dynamax-end', (side) => SCREEN.mon[side])
}
