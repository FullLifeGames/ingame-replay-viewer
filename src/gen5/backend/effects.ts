// The one dispatch from an effect's kind and cause to the module that copies its server function
// (#109, lane plan 109-5): multi-hit.ts (#162), absorb.ts, ability-status.ts (#224), status.ts,
// abilities.ts, stats.ts, field.ts, field-effects.ts and ally-switch.ts (#202), items.ts, swap.ts,
// substitute.ts, move-effects.ts, conditions.ts, bars.ts (#226), hidden.ts (#225), residual.ts
// (#162) and transform.ts (#262) each give their commands or undefined for a cause not their own. A
// multi-hit's hits come first, as no other module may write them. The absorbing abilities (#142)
// and the abilities come before the stats: each writes a raise or a drop with no cause, and only
// theirs add the pop-up's end; an ability's status comes before the statuses for the same reason.
// An event that no module writes has no sequence, and the writer lists it as unplayed (D13, #110).
// Pure: every number of the game comes in from build/gen5/bw2.json.
import type { ScriptEvent } from '../../script/events.ts'
import type { ServerCommand } from '../server-cmd.ts'
import { ABSORB_SEQUENCES } from './absorb.ts'
import { ABILITY_STATUS_SEQUENCES } from './ability-status.ts'
import { ABILITY_SEQUENCES } from './abilities.ts'
import { ALLY_SWITCH_SEQUENCES } from './ally-switch.ts'
import { BAR_SEQUENCES } from './bars.ts'
import { CONDITION_SEQUENCES } from './conditions.ts'
import { type EffectScene, sequenceCommands, type Sequences } from './effect-scene.ts'
import { FIELD_EFFECT_SEQUENCES } from './field-effects.ts'
import { FIELD_SEQUENCES } from './field.ts'
import { HIDDEN_SEQUENCES } from './hidden.ts'
import { ITEM_SEQUENCES } from './items.ts'
import { MOVE_EFFECT_SEQUENCES } from './move-effects.ts'
import { MULTI_HIT_SEQUENCES } from './multi-hit.ts'
import { RESIDUAL_SEQUENCES } from './residual.ts'
import { STAT_SEQUENCES } from './stats.ts'
import { STATUS_SEQUENCES } from './status.ts'
import { SUBSTITUTE_SEQUENCES } from './substitute.ts'
import { SWAP_SEQUENCES } from './swap.ts'
import { TRANSFORM_SEQUENCES } from './transform.ts'

/** The effects' sequence records in the order the writer asks them. */
const EFFECT_SEQUENCES: readonly Sequences[] = [
  MULTI_HIT_SEQUENCES,
  ABSORB_SEQUENCES,
  ABILITY_STATUS_SEQUENCES,
  STATUS_SEQUENCES,
  ABILITY_SEQUENCES,
  STAT_SEQUENCES,
  FIELD_SEQUENCES,
  FIELD_EFFECT_SEQUENCES,
  ITEM_SEQUENCES,
  SWAP_SEQUENCES,
  ALLY_SWITCH_SEQUENCES,
  SUBSTITUTE_SEQUENCES,
  MOVE_EFFECT_SEQUENCES,
  CONDITION_SEQUENCES,
  BAR_SEQUENCES,
  HIDDEN_SEQUENCES,
  RESIDUAL_SEQUENCES,
  TRANSFORM_SEQUENCES,
]

/** The commands of the first record that writes `event`, or undefined where none does. */
export function effectCommands(
  scene: EffectScene,
  event: ScriptEvent,
): ServerCommand[] | undefined {
  for (const sequences of EFFECT_SEQUENCES) {
    const commands = sequenceCommands(sequences, scene, event)
    if (commands !== undefined) return commands
  }
  return undefined
}
