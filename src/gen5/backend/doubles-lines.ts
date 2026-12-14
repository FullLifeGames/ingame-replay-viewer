// The lines of Black 2's set bank that only a battle of more than one Pokémon a side sends (#167),
// each by its label in pokebw2's bank and with the C that puts it, as lines.ts holds the others.
// The generator holds each label against the message IDs its function puts
// (scripts/gen5-bw2-lines.ts), so a pin that moves a line stops it by the line's label.
import { FLOW, type Gen5Line, type SetSource, setLine } from './lines.ts'

const flowSet = (fn: string): SetSource => ({ file: FLOW, function: fn, put: 'PutMsg SC_MSG_SET' })

const EFFECTIVENESS = 'ServerDisplay_EffectivenessMessageMulti'

/** The lines a hit on several targets sends in place of the standard ones
 * (ServerDisplay_EffectivenessMessageMulti and ServerDisplay_CriticalHitMessage with
 * `multipleTargets`), Helping Hand's line (HandlerHelpingHandReady) and Ally Switch's
 * (HandlerAllySwitch). */
export const GEN5_DOUBLES_LINES = {
  superEffectiveOn1: setLine('ItsSuperEffective', flowSet(EFFECTIVENESS)),
  superEffectiveOn2: setLine('ItsSuperEffective_2', flowSet(EFFECTIVENESS)),
  superEffectiveOn3: setLine('ItsSuperEffective_3', flowSet(EFFECTIVENESS)),
  notVeryEffectiveOn1: setLine('ItsNotVeryEffective', flowSet(EFFECTIVENESS)),
  notVeryEffectiveOn2: setLine('ItsNotVeryEffective_4', flowSet(EFFECTIVENESS)),
  notVeryEffectiveOn3: setLine('ItsNotVeryEffective_7', flowSet(EFFECTIVENESS)),
  criticalOn: setLine('CriticalHit', flowSet('ServerDisplay_CriticalHitMessage')),
  readyHelp: setLine('ReadyHelp', {
    file: 'src/battle/handler/move_handlers.c',
    function: 'HandlerHelpingHandReady',
    put: 'StrSetup set',
  }),
  switchedPlaces: setLine('SwitchedPlaces', {
    file: 'src/battle/handler/move_handlers.c',
    function: 'HandlerAllySwitch',
    put: 'StrSetup set',
  }),
} as const satisfies Record<string, Gen5Line>

/** The effectiveness lines by the count of Pokémon they name, one to three. */
export const SUPER_EFFECTIVE_ON = [
  GEN5_DOUBLES_LINES.superEffectiveOn1,
  GEN5_DOUBLES_LINES.superEffectiveOn2,
  GEN5_DOUBLES_LINES.superEffectiveOn3,
] as const
export const NOT_VERY_EFFECTIVE_ON = [
  GEN5_DOUBLES_LINES.notVeryEffectiveOn1,
  GEN5_DOUBLES_LINES.notVeryEffectiveOn2,
  GEN5_DOUBLES_LINES.notVeryEffectiveOn3,
] as const
