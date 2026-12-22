// The lines of Black 2's set bank for the conditions that the menu bars (#226): each one's start and
// end, and the line of the move it bars, each by its label in pokebw2's bank and with the C that
// puts it, as lines.ts holds the others. Gravity's start and end stand in effect-lines.ts, and
// Torment has no line for a barred move: the server writes none. The generator holds each label
// against the message IDs its function puts (scripts/gen5-bw2-lines.ts), so a pin that moves a line
// stops it by the line's label.
import { FLOW, type Gen5Line, setLine } from './lines.ts'

const HANDLERS = 'src/battle/handler'
const CONDITIONS = `${HANDLERS}/condition_effects.c`

/** A condition starts: the line GetConditionAddMessage picks by condition. */
const added = (label: string) =>
  setLine(label, { file: CONDITIONS, function: 'GetConditionAddMessage', put: 'message literal' })

/** A condition ends: the line Condition_SetCureMessage takes from the table. */
const cured = (label: string) =>
  setLine(label, { file: CONDITIONS, function: 'sConditionCureMessages', put: 'message row' })

/** A move is barred: ServerDisplay_MoveFailMessage's line by cause. */
const stopped = (label: string) =>
  setLine(label, {
    file: FLOW,
    function: 'ServerDisplay_MoveFailMessage',
    put: 'PutMsg SC_MSG_SET',
  })

/** The lines of Torment, Disable, Heal Block and Imprison, and of a move that each but Torment bars,
 * with Gravity's. */
export const GEN5_BAR_LINES = {
  tormented: added('SubjectedTorment'),
  tormentEnded: cured('STormentWoreOff'),
  disabled: added('SDisabled'),
  disableEnded: cured('NoLongerDisabled'),
  healBlocked: added('PreventedFromHealing'),
  healBlockEnded: cured('SHealBlockWore'),
  sealed: setLine('SealedOpponentsMoveS', {
    file: `${HANDLERS}/move_handlers.c`,
    function: 'HandlerImprison',
    put: 'message literal',
  }),
  disableStops: stopped('SDisabled_2'),
  healBlockStops: stopped('CantUseBecauseHeal'),
  sealedStops: stopped('CantUseSealed'),
  gravityStops: stopped('CantUseBecauseGravity'),
} as const satisfies Record<string, Gen5Line>
