// The pause before an ability pop-up (#134, plan §0 and D4; #172): some battle scripts of the
// pinned expansion pause (`pause B_WAIT_TIME_*`, or `pause 5`) before they call
// `BattleScript_AbilityPopUp`, most do not. The table holds the scripts that pause which the test
// replays reach or #172 names, by label, with the event kinds they play and the abilities the
// expansion sends to each, by @pkmn's id. The rows live here in TypeScript since the translate
// reads no C at run time, and plan D4 turned down a generator that reads the C's control flow.
// `scripts/gen3-pop-up-waits.test.ts` holds each row to the pinned tree: its pause, and its
// abilities against the C that sends a Pokémon down the script. Every other pop-up opens at once.
// A row whose event opens no pop-up yet (Sturdy's endure, Magic Bounce, Emergency Exit) waits for
// the step that opens one.
import { toID } from '@pkmn/dex'

import type { ScriptEvent } from '../../script/events'
import type { Wait } from '../stream/instructions'

interface PopUpWait {
  /** The kinds of the events the script plays: Flash Fire's boost starts, and its block is immune. */
  readonly kinds: readonly ScriptEvent['kind'][]
  /** The abilities the expansion sends to the script, by @pkmn's id. */
  readonly abilities: readonly string[]
  readonly wait: Wait
}

/** A Surge's terrain: one script per Surge, after `TryChangeBattleTerrain` (battle_util.c). */
const surge = (ability: string): PopUpWait => ({
  kinds: ['fieldStart'],
  abilities: [ability],
  wait: 'short',
})

/** A script for one ability that waits `wait` before its pop-up. */
const one = (ability: string, kinds: PopUpWait['kinds'], wait: Wait = 'short'): PopUpWait => ({
  kinds,
  abilities: [ability],
  wait,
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
    wait: 'short',
  },
  BattleScript_ElectricSurgeActivates: surge('electricsurge'),
  BattleScript_GrassySurgeActivates: surge('grassysurge'),
  BattleScript_MistySurgeActivates: surge('mistysurge'),
  BattleScript_PsychicSurgeActivates: surge('psychicsurge'),
  BattleScript_HadronEngineActivates: surge('hadronengine'),
  // A terrain already electric: the line #171 prints.
  BattleScript_HadronEngineActivatesInTerrain: one('hadronengine', ['effectActivate']),
  BattleScript_OrichalcumPulseActivates: one('orichalcumpulse', ['weather']),
  BattleScript_OrichalcumPulseActivatesInSun: one('orichalcumpulse', ['effectActivate']),
  BattleScript_SeedSowerActivates: surge('seedsower'),
  BattleScript_TraceActivates: one('trace', ['ability']),
  // CanAbilityPreventStatLoss (battle_stat_change.c).
  BattleScript_AbilityNoStatLoss: {
    kinds: ['fail'],
    abilities: ['clearbody', 'fullmetalbody', 'whitesmoke'],
    wait: 'short',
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
    wait: 'short',
  },
  // CanSetNonVolatileStatus (battle_util.c), for sleep.
  BattleScript_PrintAbilityMadeIneffective: {
    kinds: ['immune'],
    abilities: ['insomnia', 'vitalspirit'],
    wait: 'short',
  },
  BattleScript_ProteanActivates: {
    kinds: ['effectStart'],
    abilities: ['protean', 'libero'],
    wait: 'shortest',
  },
  // CanAbilityAbsorbMove (battle_util.c): the drain below full HP, the boost or the block.
  BattleScript_MoveHPDrain: { kinds: ['heal'], abilities: DRAIN_HP, wait: 'short' },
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
    ],
    wait: 'short',
  },
  BattleScript_SturdiedMsg: one('sturdy', ['effectActivate'], 'shortest'),
  BattleScript_SturdyPreventsOHKO: one('sturdy', ['immune']),
  BattleScript_MagicBounce: one('magicbounce', ['move']),
  BattleScript_EmergencyExit: {
    kinds: ['effectActivate'],
    abilities: ['emergencyexit', 'wimpout'],
    wait: 'five',
  },
  // The form changes of the form change table that take no script of their own.
  BattleScript_BattlerFormChange: {
    kinds: ['formChange'],
    abilities: ['schooling', 'shieldsdown', 'stancechange'],
    wait: 'five',
  },
  BattleScript_BattlerFormChangeWithString: {
    kinds: ['formChange'],
    abilities: ['forecast', 'flowergift', 'iceface', 'terashift'],
    wait: 'five',
  },
}

const ROWS = Object.values(POP_UP_WAITS)

/**
 * The wait before the pop-up of `ability` that `event` opens, if its script pauses. Each pop-up
 * names the ability whose script runs, Trace's too (#164).
 */
export function waitBefore(event: ScriptEvent, ability: string): Wait | undefined {
  const id = toID(ability)
  const row = ROWS.find(
    ({ kinds, abilities }) => kinds.includes(event.kind) && abilities.includes(id),
  )
  return row?.wait
}
