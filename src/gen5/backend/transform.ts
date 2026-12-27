// Transform and Imposter (#262): HandlerTransform (src/battle/handler/move_handlers.c) and
// HandlerImposter (ability_handlers.c) push BTL_HANDLER_TRANSFORM with the user, its target and the
// line, and BattleHandler_Transform (src/battle/btl_server_flow.c) puts the holder's pop-up for an
// Imposter, SC_TRANSFORM with the two mon IDs, the line that names both, and the pop-up's end. The
// client copies its own Pokémon of the target and then changes the picture. That copy can know
// fewer moves than Showdown's, so live play writes the moves before each menu (../live-moves.ts).
// The game drops the copy by itself as the Pokémon leaves (Clear_ForSwitch) or faints
// (Clear_ForFainted). A leading Imposter is the game's own (rules.ts). Pure: every number of the
// game comes in from build/gen5/bw2.json.
import type { ServerCommand } from '../server-cmd.ts'
import { GEN5_EFFECT_LINES } from './effect-lines.ts'
import { type EffectScene, inPopup, message, type Sequences } from './effect-scene.ts'
import { causeId } from './names.ts'
import type { EventOf } from './rules.ts'

/** SC_TRANSFORM and its line, an Imposter's inside its pop-up; undefined where the game does not
 * hold both in place. */
function transform(scene: EffectScene, event: EventOf<'transform'>): ServerCommand[] | undefined {
  const user = scene.state.inPlace(event.who)
  const target = scene.state.inPlace(event.into)
  if (user === undefined || target === undefined) return undefined
  const args = [user.monId, target.monId]
  const commands = [
    { command: 'SC_TRANSFORM', args },
    message(scene, GEN5_EFFECT_LINES.transformed, args),
  ]
  return causeId('ability', event.cause) === 'imposter' ? inPopup(user.monId, commands) : commands
}

/** The turn of one Pokémon into a copy of another. */
export const TRANSFORM_SEQUENCES = { transform } as const satisfies Sequences
