// The first Z-Power activation (#132): the Z_POWER op sets Z-Move as the mon's gimmick and plays
// B_ANIM_ZMOVE_ACTIVATE between the Z-Power line and the next line, as both
// BattleScript_ZMoveActivateDamaging and BattleScript_ZMoveActivateStatus order it
// (U/data/battle_scripts_1.s:5777-5790; U = .cache/rom/expansion at 79dd436). The animation fades
// the battle background to BG_ZMOVE_ACTIVATE, slides it, and sends the energy sprites and the Z
// symbol over the mon before it restores the background (gBattleAnimGeneral_ZMoveActivate,
// U/data/battle_anim_scripts.s:28966-28996). Z-Move draws no mark in the healthbox
// (U/src/data/gimmicks.h:20-29), so the scene looks at the sky.
import type { Stream } from '../src/gen3/stream/instructions.ts'

import { SCREEN } from './rom-shot-probes.ts'
import type { Scene } from './rom-shot-scenes.ts'

// A frame inside the op on which the Z background covers the sky.
const INSIDE = 60

/** The sky of the first Z-Power activation against the frame before it. */
export function zPowerScene(stream: Stream): Scene | undefined {
  const at = stream.instructions.findIndex((instruction) => instruction.op === 'zPower')
  if (at < 0) return undefined
  const before = 'first-zpower-before'
  const name = 'first-zpower'
  return {
    name,
    shots: [
      { name: before, done: at, frames: 0 },
      { name, done: at, frames: INSIDE },
    ],
    check: { probe: 'differs', before, after: name, region: SCREEN.sky },
  }
}
