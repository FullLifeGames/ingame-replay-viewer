// The weather an ability or a Max Move starts (#22, #135): the backend writes a WEATHER op, its
// PRINT and an ANIM op (src/gen3/translate/field.ts). An ability's weather plays WEATHER, PRINT,
// ANIM, as BattleScript_WeatherAbilityActivates orders it. A Max Move's weather plays WEATHER,
// ANIM, PRINT, since BattleScript_MoveEffectSetWeather plays B_ANIM_MAX_SET_WEATHER before the
// line. A weather another move starts has no ANIM, since the move's own animation carries it.
import type { Instruction, Stream } from '../src/gen3/stream/instructions.ts'

import { skyOf } from './rom-shot-places.ts'
import type { Scene } from './rom-shot-scenes.ts'

// The sandstorm background blends in from the first frame of the animation over 28 frames (7
// steps of 4, AnimTask_LoadSandstormBackground_Step, U/src/battle_anim_rock.c:509-545; U =
// .cache/rom/expansion at 79dd436) and holds for 101 more; the sand crescents follow after
// `delay 16` (gBattleAnimMove_Sandstorm, U/data/battle_anim_scripts.s:24673-24678). Sixty frames
// in, the blend is full.
const WEATHER_FRAMES = 60

// The start's own shapes: a WEATHER op that starts a weather, then its ANIM, or its PRINT and then
// its ANIM, in a row; the PRINT may come with the PRINT_WAIT before it (#146). A weather a move
// starts ends after its PRINT, and the next ANIM can be the upkeep's (994052's Rain Dance: "It
// started to rain!", then "Rain continues to fall." and its `rainContinues`), so a gap of any
// length would take an upkeep animation for a start's.
function weatherAnimAt(instructions: readonly Instruction[]): number {
  for (const [at, instruction] of instructions.entries()) {
    if (instruction.op !== 'weather' || instruction.weather === 'none') continue
    const anim = animAfter(instructions, at)
    if (anim !== undefined) return anim
  }
  return -1
}

/** Where the start's ANIM stands after the WEATHER at `at`, in one of the start's shapes. */
function animAfter(instructions: readonly Instruction[], at: number): number | undefined {
  if (instructions[at + 1]?.op === 'anim') return at + 1
  const line = instructions[at + 1]?.op === 'printWait' ? at + 2 : at + 1
  if (instructions[line]?.op === 'print' && instructions[line + 1]?.op === 'anim') return line + 1
  return undefined
}

/** The weather's animation against the frame before it, on the sky of the battle background. */
export function weatherScene(stream: Stream): Scene | undefined {
  const at = weatherAnimAt(stream.instructions)
  if (at < 0) return undefined
  const before = 'weather-start-before'
  const name = 'weather-start'
  return {
    name,
    shots: [
      { name: before, done: at, frames: 0 },
      { name, done: at, frames: WEATHER_FRAMES },
    ],
    check: { probe: 'differs', before, after: name, region: skyOf(stream) },
  }
}
