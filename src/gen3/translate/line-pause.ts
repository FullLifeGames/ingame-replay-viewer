// The short pause before a block line (#198) and before Substitute's own line (#240): the pinned expansion's scripts of the three terrains'
// blocks stand `pause B_WAIT_TIME_SHORT` right before the line they print
// (`BattleScript_ElectricTerrainPrevents`, `BattleScript_MistyTerrainPrevents`,
// `BattleScript_MoveUsedPsychicTerrainPrevents`; Yawn's end says its block through
// `BattleScript_TerrainPrevents`, which pauses the same). The stream writes PAUSE short with lead 0
// before such a line, as the Disguise pop-up writes its long one: no pop-up stands inside. The
// game prints 32 frames after the pause starts and the stream 33 by the interpreter's count
// (`Replay_Wait`, then the next op's own frame), the one frame #198's record holds. High Jump
// Kick's crash has no pause before its line in the pinned script (`BattleScript_RecoilIfMiss`), and
// the stream writes none. A block by Protect's family pauses the same, then plays its shield (#203).
// The lines of a move that did nothing pause as their own scripts do (#228, `unhit.ts`).
// `scripts/gen3-line-pauses.test.ts` holds each row to the pinned tree.
import { toID } from '@pkmn/dex'

import type { Anim, Wait } from '../stream/instructions'
import { byShedTail } from '../text/phrases-effects'
import { isProtecting } from '../text/phrases-turn'
import type { Context, EventOf } from './context'

export interface LinePause {
  /** The block's effect: the terrain's id as the log names it. */
  readonly effect: string
  /** The battle script's label in `data/battle_scripts_1.s`. */
  readonly script: string
  /** The script's instruction that prints the line, as the file writes it. */
  readonly print: string
  readonly wait: Wait
}

export const LINE_PAUSES: readonly LinePause[] = [
  {
    effect: 'electricterrain',
    script: 'BattleScript_ElectricTerrainPrevents',
    print: 'printstring STRINGID_ELECTRICTERRAINPREVENTS',
    wait: 'short',
  },
  {
    effect: 'mistyterrain',
    script: 'BattleScript_MistyTerrainPrevents',
    print: 'printstring STRINGID_MISTYTERRAINPREVENTS',
    wait: 'short',
  },
  {
    effect: 'psychicterrain',
    script: 'BattleScript_MoveUsedPsychicTerrainPrevents',
    print: 'printstring STRINGID_PSYCHICTERRAINPREVENTS',
    wait: 'short',
  },
]

/**
 * The block by Protect's family (`isProtecting`): the pause, the shield on the Pokémon that protects
 * itself, then the line. The game plays the shield as the move is stopped, not as Protect is set.
 */
export const SHIELD_BLOCK = {
  script: 'BattleScript_TargetProtected',
  wait: 'short',
  anim: 'protectedItself',
  animation: 'B_ANIM_PROTECTED_ITSELF',
  print: 'printstring STRINGID_PKMNPROTECTEDITSELF',
} as const satisfies { wait: Wait; anim: Anim } & Record<string, string>

/**
 * The lines of a primal weather (#227) that pause short before them: a damaging move it stops, a
 * weather it keeps out and a hit the strong winds weaken. `effect` names the row for the spec.
 */
export const WEATHER_PAUSES = {
  moveStopped: {
    effect: 'moveStopped',
    script: 'BattleScript_PrimalWeatherBlocksMove',
    print: 'printfromtable gPrimalWeatherBlocksStringIds',
    wait: 'short',
  },
  sunNotLessened: {
    effect: 'sunNotLessened',
    script: 'BattleScript_ExtremelyHarshSunlightWasNotLessened',
    print: 'printstring STRINGID_EXTREMELYHARSHSUNLIGHTWASNOTLESSENED',
    wait: 'short',
  },
  noRelief: {
    effect: 'noRelief',
    script: 'BattleScript_NoReliefFromHeavyRain',
    print: 'printstring STRINGID_NORELIEFROMHEAVYRAIN',
    wait: 'short',
  },
  windsBlowOn: {
    effect: 'windsBlowOn',
    script: 'BattleScript_MysteriousAirCurrentBlowsOn',
    print: 'printstring STRINGID_MYSTERIOUSAIRCURRENTBLOWSON',
    wait: 'short',
  },
  windsWeaken: {
    effect: 'windsWeaken',
    script: 'BattleScript_AttackWeakenedByStrongWinds',
    print: 'printstring STRINGID_ATTACKWEAKENEDBSTRONGWINDS',
    wait: 'short',
  },
} as const satisfies Readonly<Record<string, LinePause>>

/**
 * The lines of a move that did nothing (#228), each after the pause of its script; an already
 * poisoned target waits long. `resultmessage` prints the result's own line.
 */
export const RESULT_PAUSES = {
  missed: {
    effect: 'missed',
    script: 'BattleScript_MoveMissed',
    print: 'resultmessage',
    wait: 'short',
  },
  battlerAvoided: {
    effect: 'battlerAvoided',
    script: 'BattleScript_BattlerAvoidedAttack',
    print: 'printstring STRINGID_BATTLERAVOIDEDATTACK',
    wait: 'short',
  },
  targetAvoids: {
    effect: 'targetAvoids',
    script: 'BattleScript_TargetAvoidsAttack',
    print: 'printstring STRINGID_PKMNAVOIDEDATTACK',
    wait: 'short',
  },
  failed: {
    effect: 'failed',
    script: 'BattleScript_ButItFailed',
    print: 'resultmessage',
    wait: 'short',
  },
  blockedByDynamax: {
    effect: 'blockedByDynamax',
    script: 'BattleScript_MoveBlockedByDynamax',
    print: 'printstring STRINGID_MOVEBLOCKEDBYDYNAMAX',
    wait: 'short',
  },
  failedReturning: {
    effect: 'failedReturning',
    script: 'BattleScript_ButItFailedRet',
    print: 'printstring STRINGID_BUTITFAILED',
    wait: 'short',
  },
  notAffected: {
    effect: 'notAffected',
    script: 'BattleScript_NotAffected',
    print: 'resultmessage',
    wait: 'short',
  },
  notAffectedAttacker: {
    effect: 'notAffectedAttacker',
    script: 'BattleScript_DoesntAffectTargetAtkString',
    print: 'printstring STRINGID_ITDOESNTAFFECT',
    wait: 'short',
  },
  notAffectedScripting: {
    effect: 'notAffectedScripting',
    script: 'BattleScript_DoesntAffectScripting',
    print: 'printstring STRINGID_ITDOESNTAFFECTSCR',
    wait: 'short',
  },
  alreadyAsleep: {
    effect: 'slp',
    script: 'BattleScript_AlreadyAsleep',
    print: 'printstring STRINGID_PKMNALREADYASLEEP',
    wait: 'short',
  },
  alreadyParalyzed: {
    effect: 'par',
    script: 'BattleScript_AlreadyParalyzed',
    print: 'printstring STRINGID_PKMNISALREADYPARALYZED',
    wait: 'short',
  },
  alreadyBurned: {
    effect: 'brn',
    script: 'BattleScript_AlreadyBurned',
    print: 'printstring STRINGID_PKMNALREADYHASBURN',
    wait: 'short',
  },
  alreadyPoisoned: {
    effect: 'psn',
    script: 'BattleScript_AlreadyPoisoned',
    print: 'printstring STRINGID_PKMNALREADYPOISONED',
    wait: 'long',
  },
  hasSubstitute: {
    effect: 'substitute',
    script: 'BattleScript_AlreadyHasSubstitute',
    print: 'printstring STRINGID_PKMNHASSUBSTITUTE',
    wait: 'short',
  },
  substituteWeak: {
    effect: 'substituteWeak',
    script: 'BattleScript_SubstituteString',
    print: 'printfromtable gSubstituteUsedStringIds',
    wait: 'short',
  },
} as const satisfies Readonly<Record<string, LinePause>>

/**
 * Substitute's line as it starts: `BattleScript_EffectSubstitute` falls through to the script that
 * says too little HP, so both lines pause alike. Shed Tail has its own script and line.
 */
export const SUBSTITUTE_PAUSE: LinePause = {
  ...RESULT_PAUSES.substituteWeak,
  effect: 'substitute',
}

/**
 * The status checks of these abilities open the pop-up and then go to the script that pauses before
 * "It doesn't affect" (`CanSetNonVolatileStatus`), so the pause stands behind the pop-up. `effect`
 * and `print` are that script's, `through`.
 */
export const BEHIND_POP_UP = {
  ...RESULT_PAUSES.notAffectedAttacker,
  script: 'BattleScript_ImmunityProtected',
  through: RESULT_PAUSES.notAffectedAttacker.script,
  abilities: ['immunity', 'limber', 'waterveil', 'waterbubble', 'sweetveil', 'pastelveil'],
} as const

/** Yawn's end names the block by a table of lines; its script pauses before the print as well. */
export const YAWN_END_BLOCK = {
  script: 'BattleScript_TerrainPrevents',
  print: 'printfromtable gTerrainPreventsStringIds',
} as const

/**
 * The lines whose script prints them with no pause before: the crash of a missed High Jump Kick,
 * a move that its own condition keeps from a target (`unhit.ts`), Shed Tail's line and a
 * revival's (#240).
 */
export const UNPAUSED_LINES = [
  { script: 'BattleScript_RecoilIfMiss', print: 'printstring STRINGID_PKMNCRASHED' },
  {
    script: 'BattleScript_ItDoesntAffectScrTarget',
    print: 'printstring STRINGID_ITDOESNTAFFECTSCR',
  },
  { script: 'BattleScript_EffectShedTail', print: 'printstring STRINGID_SHEDITSTAIL' },
  {
    script: 'BattleScript_EffectRevivalBlessing',
    print: 'printstring STRINGID_PKMNREVIVEDREADYTOFIGHT',
  },
] as const

/** Writes the pause before the line of a Substitute that starts, unless Shed Tail started it. */
export function leadStart({ effect, cause, line }: EventOf<'effectStart'>, ctx: Context): void {
  if (toID(effect.name) !== SUBSTITUTE_PAUSE.effect || byShedTail(cause)) return
  ctx.emit(line, { op: 'pause', wait: SUBSTITUTE_PAUSE.wait, lead: 0 })
}

/** Writes what the script of a block plays before its line: a pause, and the shield of Protect. */
export function leadBlock({ who, effect, line }: EventOf<'block'>, ctx: Context): void {
  if (isProtecting(effect)) {
    ctx.emit(line, { op: 'pause', wait: SHIELD_BLOCK.wait, lead: 0 })
    ctx.emit(line, { op: 'anim', side: ctx.positionOf(who), anim: SHIELD_BLOCK.anim })
    return
  }
  const row = LINE_PAUSES.find((each) => each.effect === toID(effect.name))
  if (row !== undefined) ctx.emit(line, { op: 'pause', wait: row.wait, lead: 0 })
}
