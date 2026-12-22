// The lines of Black 2's text banks that came with its doubles (#167, #225), mostly lines that only
// a battle of more than one Pokémon a side sends, each by its label in pokebw2's bank and with the
// C that puts it, as lines.ts holds the others.
// The generator holds each label against the message IDs its function puts
// (scripts/gen5-bw2-lines.ts), so a pin that moves a line stops it by the line's label.
import { FLOW, type Gen5Line, type SetSource, setLine, standardLine } from './lines.ts'

const flowSet = (fn: string): SetSource => ({ file: FLOW, function: fn, put: 'PutMsg SC_MSG_SET' })

const EFFECTIVENESS = 'ServerDisplay_EffectivenessMessageMulti'

/** The source of a line that the handler `fn` of the file `name` sets up as its string. */
const handlerSet = (name: string, fn: string): SetSource => ({
  file: `src/battle/handler/${name}_handlers.c`,
  function: fn,
  put: 'StrSetup set',
})

/** The lines a hit on several targets sends in place of the standard ones
 * (ServerDisplay_EffectivenessMessageMulti and ServerDisplay_CriticalHitMessage with
 * `multipleTargets`), Helping Hand's line (HandlerHelpingHandReady), Ally Switch's
 * (HandlerAllySwitch), Wide Guard's and Quick Guard's blocks (HandlerSideWideGuard,
 * HandlerSideQuickGuard), Quick Guard's own of its side (HandlerQuickGuard), the line of Lightning
 * Rod and Storm Drain as they draw a move (HandlerLightningRodStart) and Telepathy's
 * (HandlerTelepathy). */
export const GEN5_DOUBLES_LINES = {
  superEffectiveOn1: setLine('ItsSuperEffective', flowSet(EFFECTIVENESS)),
  superEffectiveOn2: setLine('ItsSuperEffective_2', flowSet(EFFECTIVENESS)),
  superEffectiveOn3: setLine('ItsSuperEffective_3', flowSet(EFFECTIVENESS)),
  notVeryEffectiveOn1: setLine('ItsNotVeryEffective', flowSet(EFFECTIVENESS)),
  notVeryEffectiveOn2: setLine('ItsNotVeryEffective_4', flowSet(EFFECTIVENESS)),
  notVeryEffectiveOn3: setLine('ItsNotVeryEffective_7', flowSet(EFFECTIVENESS)),
  criticalOn: setLine('CriticalHit', flowSet('ServerDisplay_CriticalHitMessage')),
  readyHelp: setLine('ReadyHelp', handlerSet('move', 'HandlerHelpingHandReady')),
  switchedPlaces: setLine('SwitchedPlaces', handlerSet('move', 'HandlerAllySwitch')),
  wideGuardBlocked: setLine('WideGuardProtected', handlerSet('side', 'HandlerSideWideGuard')),
  quickGuardBlocked: setLine('QuickGuardProtected', handlerSet('side', 'HandlerSideQuickGuard')),
  quickGuardSet: standardLine('QuickGuardProtectedTeam', {
    file: 'src/battle/handler/move_handlers.c',
    function: 'HandlerQuickGuard',
    put: 'message literal',
  }),
  drewAttack: setLine('TookAttack', handlerSet('ability', 'HandlerLightningRodStart')),
  telepathy: setLine('AvoidsAttacksByIts', handlerSet('ability', 'HandlerTelepathy')),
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
