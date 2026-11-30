// The pause before an ability pop-up (#134, plan §0 and D4): some battle scripts of the pinned
// expansion pause (`pause B_WAIT_TIME_*`) before they call `BattleScript_AbilityPopUp`, most do
// not. The table holds the scripts the test replays reach that pause, by label, with the abilities
// the expansion sends to each, by @pkmn's id. The rows live here in TypeScript since the translate
// reads no C at run time, and plan D4 turned down a generator that reads the C's control flow.
// `scripts/gen3-pop-up-waits.test.ts` holds each row to the pinned tree: its pause, and its
// abilities against the C arms that send a Pokémon down the script. Every other pop-up opens at
// once.
import { toID } from '@pkmn/dex'

import type { ScriptEvent } from '../../script/events'
import type { Wait } from '../stream/instructions'

interface PopUpWait {
  /** The kind of the event the script plays. */
  readonly kind: ScriptEvent['kind']
  /** The abilities the expansion sends to the script, by @pkmn's id. */
  readonly abilities: readonly string[]
  readonly wait: Wait
}

/** A Surge's terrain: one script per Surge, after `TryChangeBattleTerrain` (battle_util.c). */
const surge = (ability: string): PopUpWait => ({
  kind: 'fieldStart',
  abilities: [ability],
  wait: 'short',
})

export const POP_UP_WAITS: Readonly<Record<string, PopUpWait>> = {
  // TryChangeWeatherWithAbility (battle_util.c) for every weather ability but Orichalcum Pulse.
  BattleScript_WeatherAbilityActivates: {
    kind: 'weather',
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
  BattleScript_TraceActivates: { kind: 'ability', abilities: ['trace'], wait: 'short' },
  // CanAbilityPreventStatLoss (battle_stat_change.c).
  BattleScript_AbilityNoStatLoss: {
    kind: 'fail',
    abilities: ['clearbody', 'fullmetalbody', 'whitesmoke'],
    wait: 'short',
  },
  // CanSetNonVolatileStatus (battle_util.c), for sleep.
  BattleScript_PrintAbilityMadeIneffective: {
    kind: 'immune',
    abilities: ['insomnia', 'vitalspirit'],
    wait: 'short',
  },
  BattleScript_ProteanActivates: {
    kind: 'effectStart',
    abilities: ['protean', 'libero'],
    wait: 'shortest',
  },
}

const ROWS = Object.values(POP_UP_WAITS)

/** The ability behind `event`, if an ability caused it. */
const causeOf = (event: ScriptEvent) =>
  'cause' in event && event.cause.kind === 'ability' ? event.cause.name : undefined

/**
 * The wait before the pop-up of `ability` that `event` opens, if its script pauses. The script
 * runs for the event's cause where that differs from the pop-up's ability: Trace shows the ability
 * it took.
 */
export function waitBefore(event: ScriptEvent, ability: string): Wait | undefined {
  const cause = causeOf(event)
  const ids: readonly string[] = [toID(ability), ...(cause === undefined ? [] : [toID(cause)])]
  const row = ROWS.find(
    ({ kind, abilities }) => kind === event.kind && abilities.some((id) => ids.includes(id)),
  )
  return row?.wait
}
