// The pause before an ability pop-up (#134, plan §0 and D4; #172): some battle scripts of the
// pinned expansion pause (`pause B_WAIT_TIME_*`, or `pause 5`) before they call
// `BattleScript_AbilityPopUp`, most do not. The table holds the scripts that pause which the test
// replays reach or #172 names, by label, with the event kinds they play and the abilities the
// expansion sends to each, by @pkmn's id. The rows live here in TypeScript since the translate
// reads no C at run time, and plan D4 turned down a generator that reads the C's control flow.
// `scripts/gen3-pop-up-waits.test.ts` holds each row to the pinned tree: its pause, and its
// abilities against the C that sends a Pokémon down the script, and its lead against the commands
// the script runs between its pause and its pop-up. Every other pop-up opens at once.
// A row whose event opens no pop-up yet (Sturdy's endure, Magic Bounce, Emergency Exit) waits for
// the step that opens one.
import { toID } from '@pkmn/dex'

import type { ScriptEvent } from '../../script/events'
import type { Wait } from '../stream/instructions'

/** PAUSE's operands: the script's wait, and the commands between it and the pop-up less one. */
interface Pause {
  readonly wait: Wait
  readonly lead: number
}

interface PopUpWait extends Pause {
  /** The kinds of the events the script plays: Flash Fire's boost starts, and its block is immune. */
  readonly kinds: readonly ScriptEvent['kind'][]
  /** The abilities the expansion sends to the script, by @pkmn's id. */
  readonly abilities: readonly string[]
  /**
   * The forms the script changes into, by @pkmn's id, where one ability takes two scripts by the
   * form: Ice Face breaks on a hit and comes back in snow (#171).
   */
  readonly into?: readonly string[]
}

/** The abilities that change the type before the move (`protean.ts` reads the pair too). */
export const PROTEAN_ABILITIES = ['protean', 'libero'] as const

/** `pause B_WAIT_TIME_SHORT`, then `call BattleScript_AbilityPopUp`, which runs one command more. */
const SHORT: Pause = { wait: 'short', lead: 1 }

/**
 * `pause 5`, then `call BattleScript_AbilityPopUpScripting`, which runs a command and goes to
 * `BattleScript_AbilityPopUp`.
 */
const FIVE: Pause = { wait: 'five', lead: 3 }

/** A Surge's terrain: one script per Surge, after `TryChangeBattleTerrain` (battle_util.c). */
const surge = (ability: string): PopUpWait => ({
  kinds: ['fieldStart'],
  abilities: [ability],
  ...SHORT,
})

/** A script for one ability that makes `pause` before its pop-up. */
const one = (ability: string, kinds: PopUpWait['kinds'], pause = SHORT): PopUpWait => ({
  kinds,
  abilities: [ability],
  ...pause,
})

/** The abilities whose drain heals them (`AbsorbedByDrainHpAbility`, battle_util.c). */
const DRAIN_HP = ['voltabsorb', 'waterabsorb', 'dryskin', 'eartheater']

export const POP_UP_WAITS: Readonly<Record<string, PopUpWait>> = {
  // TryChangeWeatherWithAbility (battle_util.c) for every weather ability but Orichalcum Pulse.
  BattleScript_WeatherAbilityActivates: {
    kinds: ['weather'],
    abilities: [
      'drizzle',
      'drought',
      'sandstream',
      'snowwarning',
      'sandspit',
      'desolateland',
      'primordialsea',
      'deltastream',
    ],
    ...SHORT,
  },
  BattleScript_ElectricSurgeActivates: surge('electricsurge'),
  BattleScript_GrassySurgeActivates: surge('grassysurge'),
  BattleScript_MistySurgeActivates: surge('mistysurge'),
  BattleScript_PsychicSurgeActivates: surge('psychicsurge'),
  BattleScript_HadronEngineActivates: surge('hadronengine'),
  // A terrain already electric: the line #171 prints.
  BattleScript_HadronEngineActivatesInTerrain: one('hadronengine', ['effectActivate']),
  // `copybyte` before the call.
  BattleScript_OrichalcumPulseActivates: one('orichalcumpulse', ['weather'], { ...SHORT, lead: 2 }),
  BattleScript_OrichalcumPulseActivatesInSun: one('orichalcumpulse', ['effectActivate']),
  BattleScript_SeedSowerActivates: surge('seedsower'),
  // Through BattleScript_AbilityPopUpScripting, as the form changes.
  BattleScript_TraceActivates: one('trace', ['ability'], { ...SHORT, lead: 3 }),
  // CanAbilityPreventStatLoss (battle_stat_change.c).
  BattleScript_AbilityNoStatLoss: {
    kinds: ['fail'],
    abilities: ['clearbody', 'fullmetalbody', 'whitesmoke'],
    ...SHORT,
  },
  // AbilityPreventsSpecificStatDrop and, against Intimidate, IsIntimidateBlocked.
  BattleScript_AbilityNoSpecificStatLoss: {
    kinds: ['fail'],
    abilities: [
      'illuminate',
      'keeneye',
      'mindseye',
      'hypercutter',
      'bigpecks',
      'innerfocus',
      'scrappy',
      'owntempo',
      'oblivious',
    ],
    ...SHORT,
  },
  // CanSetNonVolatileStatus (battle_util.c), for sleep.
  BattleScript_PrintAbilityMadeIneffective: {
    kinds: ['immune'],
    abilities: ['insomnia', 'vitalspirit'],
    ...SHORT,
  },
  BattleScript_ProteanActivates: {
    kinds: ['effectStart'],
    abilities: PROTEAN_ABILITIES,
    wait: 'shortest',
    lead: 1,
  },
  // CanAbilityAbsorbMove (battle_util.c): the drain below full HP, the boost or the block.
  BattleScript_MoveHPDrain: { kinds: ['heal'], abilities: DRAIN_HP, ...SHORT },
  BattleScript_FlashFireBoost: one('flashfire', ['effectStart', 'immune']),
  BattleScript_AbilityProtectedTarget: {
    kinds: ['immune'],
    abilities: [
      ...DRAIN_HP,
      'motordrive',
      'lightningrod',
      'stormdrain',
      'sapsipper',
      'wellbakedbody',
      'windrider',
      'soundproof',
      'bulletproof',
      'goodasgold',
      // The abilities that keep a move out by its type (`CalcTypeEffectivenessMultiplier`, #228).
      'levitate',
      'wonderguard',
      'telepathy',
    ],
    ...SHORT,
  },
  // CanSetNonVolatileStatus (battle_util.c), for a status that the ability keeps out.
  BattleScript_AbilityProtectsDoesntAffectRet: {
    kinds: ['immune'],
    abilities: ['thermalexchange', 'comatose', 'purifyingsalt', 'leafguard', 'shieldsdown'],
    ...SHORT,
  },
  // Attract and Taunt on Oblivious (battle_script_commands.c).
  BattleScript_NotAffectedAbilityPopUp: {
    kinds: ['immune'],
    abilities: ['oblivious'],
    ...SHORT,
  },
  // A powder move on Overcoat: two branches and the call stand between its pause and its pop-up.
  BattleScript_PowderMoveNoEffect: one('overcoat', ['immune'], { ...SHORT, lead: 3 }),
  // Through BattleScript_AbilityPopUpTarget, which runs a command before BattleScript_AbilityPopUp.
  BattleScript_SturdiedMsg: one('sturdy', ['effectActivate'], { wait: 'shortest', lead: 2 }),
  BattleScript_SturdyPreventsOHKO: one('sturdy', ['immune']),
  BattleScript_MagicBounce: one('magicbounce', ['move']),
  BattleScript_EmergencyExit: {
    kinds: ['effectActivate'],
    abilities: ['emergencyexit', 'wimpout'],
    ...FIVE,
  },
  // The lasting form changes (#171). Ice Face breaks through `BattleScript_IceFaceNullsDamage`,
  // which calls the second script and does nothing else, and comes back in snow through
  // `BattleScript_BattlerFormChangeWithString`.
  BattleScript_BattleBondActivatesOnMoveEndAttacker: one('battlebond', ['formChange'], {
    wait: 'five',
    lead: 2,
  }),
  BattleScript_TargetFormChangeWithString: {
    kinds: ['formChange'],
    abilities: ['iceface'],
    into: ['eiscuenoice'],
    wait: 'five',
    lead: 2,
  },
  BattleScript_ZeroToHeroActivates: one('zerotohero', ['effectActivate'], {
    wait: 'short',
    lead: 3,
  }),
  // The form changes of the form change table that take no script of their own.
  BattleScript_BattlerFormChange: {
    kinds: ['formChange'],
    abilities: ['schooling', 'shieldsdown', 'stancechange'],
    ...FIVE,
  },
  BattleScript_BattlerFormChangeWithString: {
    kinds: ['formChange'],
    abilities: ['forecast', 'flowergift', 'iceface', 'terashift'],
    ...FIVE,
  },
}

const ROWS = Object.values(POP_UP_WAITS)

/**
 * The PAUSE before the pop-up of `ability` that `event` opens, if its script pauses. Each pop-up
 * names the ability whose script runs, Trace's too (#164).
 */
export function pauseBefore(event: ScriptEvent, ability: string): Pause | undefined {
  const id = toID(ability)
  const form = event.kind === 'formChange' ? toID(event.species) : undefined
  const row = ROWS.find(
    ({ kinds, abilities, into }) =>
      kinds.includes(event.kind) &&
      abilities.includes(id) &&
      (into === undefined || (form !== undefined && into.includes(form))),
  )
  return row === undefined ? undefined : { wait: row.wait, lead: row.lead }
}
