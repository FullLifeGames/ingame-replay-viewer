// Phrases for moves, hits, faints and stat changes (plan §5): each takes the names and values an
// event carries and returns the game's text in Unicode. The backend encodes it for PRINT.
import type { BoostID, StatusName } from '@pkmn/data'
import { toID } from '@pkmn/dex'

import type { EffectivenessEvent } from '../../script/hit-events'
import type { Effect } from '../../script/types'
import { Gen3Error } from '../errors'
import { held, itemName, type Mon, moveName, nameAtStart, nameInside, ownerAtStart } from './names'
import { ownPhrase, type Phrase, tagged } from './template'

export const MOVE_TEMPLATES = {
  usedMove: tagged('sText_AttackerUsedX', (user: Mon, move: string) => {
    return `${nameAtStart(user)} used ${move}!`
  }),
  avoided: tagged('STRINGID_PKMNAVOIDEDATTACK', (target: Mon) => {
    return `${nameAtStart(target)} avoided the attack!`
  }),
  critical: tagged('STRINGID_CRITICALHIT', () => 'A critical hit!'),
  superEffective: tagged('STRINGID_SUPEREFFECTIVE', () => "It's super effective!"),
  notVeryEffective: tagged('STRINGID_NOTVERYEFFECTIVE', () => "It's not very effective…"),
  // A spread move names whom it hit, two foes alike in one line (`Cmd_critmessage` and
  // `Cmd_resultmessage`, src/battle_script_commands.c); the second foe has no prefix.
  criticalOn: tagged('STRINGID_CRITICALHITONDEF', (who: Mon) => {
    return `A critical hit on ${nameInside(who)}!`
  }),
  superEffectiveOn: tagged('STRINGID_SUPEREFFECTIVEONDEF', (who: Mon) => {
    return `It's super effective on ${nameInside(who)}!`
  }),
  notVeryEffectiveOn: tagged('STRINGID_NOTVERYEFFECTIVEONDEF', (who: Mon) => {
    return `It's not very effective on ${nameInside(who)}.`
  }),
  superEffectiveOnTwo: tagged('STRINGID_SUPEREFFECTIVETWOFOES', (who: Mon, ally: string) => {
    return `It's super effective on ${nameInside(who)} and ${ally}!`
  }),
  notVeryEffectiveOnTwo: tagged('STRINGID_NOTVERYEFFECTIVETWOFOES', (who: Mon, ally: string) => {
    return `It's not very effective on ${nameInside(who)} and ${ally}.`
  }),
  // Champions' tier 2, four times or a quarter as effective (`Cmd_resultmessage` with
  // MOVE_RESULT_EXTREMELY_EFFECTIVE and MOVE_RESULT_MOSTLY_INEFFECTIVE).
  extremelyEffective: tagged('STRINGID_EXTREMELYEFFECTIVE', () => "It's extremely effective!"),
  mostlyIneffective: tagged('STRINGID_MOSTLYINEFFECTIVE', () => "It's mostly ineffective…"),
  extremelyEffectiveOn: tagged('STRINGID_EXTREMELYEFFECTIVEONDEF', (who: Mon) => {
    return `It's extremely effective on ${nameInside(who)}!`
  }),
  mostlyIneffectiveOn: tagged('STRINGID_MOSTLYINEFFECTIVEONDEF', (who: Mon) => {
    return `It's mostly ineffective on ${nameInside(who)}.`
  }),
  extremelyEffectiveOnTwo: tagged(
    'STRINGID_EXTREMELYEFFECTIVETWOFOES',
    (who: Mon, ally: string) => {
      return `It's extremely effective on ${nameInside(who)} and ${ally}!`
    },
  ),
  mostlyIneffectiveOnTwo: tagged('STRINGID_MOSTLYINEFFECTIVETWOFOES', (who: Mon, ally: string) => {
    return `It's mostly ineffective on ${nameInside(who)} and ${ally}.`
  }),
  // `BattleScript_MultiHitPrintStrings` (data/battle_scripts_1.s); `BS_MultiHitPlurality`
  // (src/battle_script_commands.c) gives B_BUFF2 "" for one hit and "s" for more.
  hitCount: tagged('STRINGID_HITXTIMES', (hits: number) => {
    return `The Pokémon was hit ${String(hits)} time${hits === 1 ? '' : 's'}!`
  }),
  doesntAffect: tagged('STRINGID_ITDOESNTAFFECT', (who: Mon) => {
    return `It doesn't affect ${nameInside(who)}…`
  }),
  // `BattleScript_OwnTempoPrevents` and `BattleScript_SwaggerOwnTempoPrevents`
  // (data/battle_scripts_1.s), with the target as `sBATTLER`.
  cannotBeConfused: tagged('STRINGID_PKMNPREVENTSCONFUSIONWITH', (who: Mon) => {
    return `${nameAtStart(who)} cannot be confused!`
  }),
  failed: tagged('STRINGID_BUTITFAILED', () => 'But it failed!'),
  // `resultmessage` for MOVE_RESULT_ONE_HIT_KO (src/battle_script_commands.c).
  oneHitKo: tagged('STRINGID_ONEHITKO', () => "It's a one-hit KO!"),
  // B_MSG_SUBSTITUTE_FAILED in `gSubstituteUsedStringIds`; `BattleScript_EffectSubstitute`
  // prints it and skips the animation (data/battle_scripts_1.s).
  substituteWeak: tagged('STRINGID_TOOWEAKFORSUBSTITUTE', () => {
    return 'But it does not have enough HP left to make a substitute!'
  }),
  // `BattleScript_AlreadyHasSubstitute` prints it before the animation (data/battle_scripts_1.s).
  hasSubstitute: tagged('STRINGID_PKMNHASSUBSTITUTE', (who: Mon) => {
    return `${nameAtStart(who)} already has a substitute!`
  }),
  alreadyAsleep: tagged('STRINGID_PKMNALREADYASLEEP', (who: Mon) => {
    return `${nameAtStart(who)} is already asleep!`
  }),
  alreadyPoisoned: tagged('STRINGID_PKMNALREADYPOISONED', (who: Mon) => {
    return `${nameAtStart(who)} is already poisoned!`
  }),
  alreadyParalyzed: tagged('STRINGID_PKMNISALREADYPARALYZED', (who: Mon) => {
    return `${nameAtStart(who)} is already paralyzed!`
  }),
  alreadyBurned: tagged('STRINGID_PKMNALREADYHASBURN', (who: Mon) => {
    return `${nameAtStart(who)} is already burned!`
  }),
  statsNotLowered: tagged('STRINGID_PKMNPREVENTSSTATLOSSWITH', (who: Mon) => {
    return `${ownerAtStart(who)} stats were not lowered!`
  }),
  fainted: tagged('STRINGID_BATTLERFAINTED', (who: Mon) => `${nameAtStart(who)} fainted!`),
}

export const STAT_TEMPLATES = {
  atk: tagged('sText_Attack', () => 'Attack'),
  def: tagged('sText_Defense', () => 'Defense'),
  spa: tagged('sText_SpAttack', () => 'Sp. Atk'),
  spd: tagged('sText_SpDefense', () => 'Sp. Def'),
  spe: tagged('sText_Speed', () => 'Speed'),
  accuracy: tagged('sText_Accuracy', () => 'accuracy'),
  evasion: tagged('sText_Evasiveness', () => 'evasiveness'),
  sharply: tagged('gText_StatSharply', () => ' sharply'),
  drastically: tagged('gText_drastically', () => ' drastically'),
  harshly: tagged('STRINGID_STATHARSHLY', () => 'harshly '),
  severely: tagged('gText_severely', () => 'severely '),
  rose: tagged('STRINGID_STATROSE', (who: Mon, stat: string, how: string) => {
    return `${ownerAtStart(who)} ${stat} rose${how}!`
  }),
  fell: tagged('STRINGID_STATFELL', (who: Mon, stat: string, how: string) => {
    return `${ownerAtStart(who)} ${stat} ${how}fell!`
  }),
  // `BattleScript_QuarkDriveActivates`, `ProtosynthesisActivates` and `BoosterEnergy` (#197), with
  // the holder as B_SCR and the stat as B_BUFF1.
  heightened: tagged('STRINGID_STATWASHEIGHTENED', (who: Mon, stat: string) => {
    return `${ownerAtStart(who)} ${stat} was heightened!`
  }),
  wontRise: tagged('STRINGID_STATSWONTINCREASE', (who: Mon, stat: string) => {
    return `${ownerAtStart(who)} ${stat} won't go any higher!`
  }),
  wontFall: tagged('STRINGID_STATSWONTDECREASE', (who: Mon, stat: string) => {
    return `${ownerAtStart(who)} ${stat} won't go any lower!`
  }),
  // B_MSG_STAT_CHANGED_BELLY_DRUM: `ChangeStatBuffs` (src/battle_stat_change.c) picks it for
  // EFFECT_BELLY_DRUM in place of the "rose" line.
  maxedAttack: tagged('STRINGID_PKMNCUTHPMAXEDATTACK', (who: Mon) => {
    return `${nameAtStart(who)} cut its own HP and maximized its Attack!`
  }),
  // B_MSG_STAT_CHANGED_ITEM: `StatChanged` (src/battle_stat_change.c) picks it for a change an
  // item makes (`STAT_CHANGE_ITEM`), as Gen 3's berries and Berserk Gene do; B_BUFF2 is the
  // "sharply" or "harshly" of the stages.
  itemRose: tagged(
    'STRINGID_USINGITEMSTATOFPKMNROSE',
    (who: Mon, item: string, stat: string, how: string) => {
      return `The ${item}${how} boosted ${nameInside(who)}'s ${stat}!`
    },
  ),
  itemFell: tagged(
    'STRINGID_USINGITEMSTATOFPKMNFELL',
    (who: Mon, item: string, stat: string, how: string) => {
      return `The ${item}${how} lowered ${nameInside(who)}'s ${stat}!`
    },
  ),
  // `BattleScript_EffectHaze` (data/battle_scripts_1.s) prints it after the move's animation.
  changesGone: tagged('STRINGID_STATCHANGESGONE', () => 'All stat changes were eliminated!'),
}

export function usedMove(user: Mon, move: string): string {
  return MOVE_TEMPLATES.usedMove.render(user, moveName(move))
}

/** The game has no "missed" line: the target avoids the attack. Without one, ours stands in. */
export function missed(user: Mon, target: Mon | undefined): Phrase {
  if (target !== undefined) return { text: MOVE_TEMPLATES.avoided.render(target) }
  return ownPhrase(`${ownerAtStart(user)} attack missed!`, 'a miss without a target')
}

/** A critical hit; a spread move's names `who`. */
export const critical = (who?: Mon) =>
  who === undefined ? MOVE_TEMPLATES.critical.render() : MOVE_TEMPLATES.criticalOn.render(who)

/** An effectiveness line as the battle script gives it: Champions' tier 2 has lines of its own. */
export type Said = Pick<EffectivenessEvent, 'effectiveness' | 'tier'>

const TIER_1 = { super: 'superEffective', resisted: 'notVeryEffective' } as const
const TIER_2 = { super: 'extremelyEffective', resisted: 'mostlyIneffective' } as const

/** The effectiveness of a hit; a spread move's names `who`, with the `ally` it hit alike. */
export function effective({ effectiveness, tier }: Said, who?: Mon, ally?: Mon): string {
  const template = (tier === 2 ? TIER_2 : TIER_1)[effectiveness]
  if (who === undefined) return MOVE_TEMPLATES[template].render()
  if (ally === undefined) return MOVE_TEMPLATES[`${template}On`].render(who)
  return MOVE_TEMPLATES[`${template}OnTwo`].render(who, ally.name)
}

/** The count line after a multi-hit move's last hit. */
export const hitCount = (hits: number) => MOVE_TEMPLATES.hitCount.render(hits)

/** An immunity the log names confusion for has its own line (Own Tempo's); any other has none. */
export function immune(who: Mon, effect?: Effect): string {
  if (effect && toID(effect.name) === 'confusion')
    return MOVE_TEMPLATES.cannotBeConfused.render(who)
  return MOVE_TEMPLATES.doesntAffect.render(who)
}

/**
 * Keyed by the effect's id: a status, `unboost`, or a move such as `move: Substitute`. Shed Tail
 * fails on a Substitute as Substitute does (`BattleScript_AlreadyHasSubstitute`).
 */
type Already = StatusName | 'unboost' | 'substitute' | 'shedtail'
const ALREADY: Partial<Record<Already, (who: Mon) => string>> = {
  slp: MOVE_TEMPLATES.alreadyAsleep.render,
  psn: MOVE_TEMPLATES.alreadyPoisoned.render,
  tox: MOVE_TEMPLATES.alreadyPoisoned.render,
  par: MOVE_TEMPLATES.alreadyParalyzed.render,
  brn: MOVE_TEMPLATES.alreadyBurned.render,
  unboost: MOVE_TEMPLATES.statsNotLowered.render,
  substitute: MOVE_TEMPLATES.hasSubstitute.render,
  shedtail: MOVE_TEMPLATES.hasSubstitute.render,
}

/**
 * A failure the log names a status, `unboost` or a Substitute already up for has its own line,
 * and so has one for too little HP (`weak`, Substitute's); any other fails.
 */
export function failed(who: Mon, effect: Effect | undefined, weak?: true): string {
  if (weak) return MOVE_TEMPLATES.substituteWeak.render()
  const own = effect && ALREADY[toID(effect.name) as keyof typeof ALREADY]
  return own ? own(who) : MOVE_TEMPLATES.failed.render()
}

export const oneHitKo = () => MOVE_TEMPLATES.oneHitKo.render()

/** A move whose target is gone: `CancelerNoTarget` runs `BattleScript_ButItFailed`. */
export const noTarget = () => MOVE_TEMPLATES.failed.render()

export const fainted = (who: Mon) => MOVE_TEMPLATES.fainted.render(who)

/** A stat's name as the game inserts it, such as "Sp. Atk". */
export const statName = (stat: BoostID) => held(STAT_TEMPLATES[stat].render())

const RISES = ['', STAT_TEMPLATES.sharply.render(), STAT_TEMPLATES.drastically.render()]
const FALLS = ['', STAT_TEMPLATES.harshly.render(), STAT_TEMPLATES.severely.render()]

/** The word for 1, 2, 3 or more stages: "", "sharply", "drastically"; the same for falls. */
function howMuch(stages: number): string {
  const words = stages > 0 ? RISES : FALLS
  return held(words[Math.min(Math.abs(stages), words.length) - 1] ?? '')
}

/**
 * "rose", "rose sharply", "rose drastically" for 1, 2, 3 or more stages; the same for falls.
 * By its `cause`, Belly Drum's change says the maxed Attack instead, and an item's says the item.
 */
export function statChanged(who: Mon, stat: BoostID, stages: number, cause?: Effect): string {
  if (cause !== undefined && toID(cause.name) === 'bellydrum')
    return STAT_TEMPLATES.maxedAttack.render(who)
  if (stages === 0)
    throw new Gen3Error(`a change of 0 stages has no direction; ${stat} of ${who.name}`)
  const how = howMuch(stages)
  if (cause?.kind === 'item') {
    const template = stages > 0 ? STAT_TEMPLATES.itemRose : STAT_TEMPLATES.itemFell
    return template.render(who, itemName(cause.name), statName(stat), how)
  }
  const template = stages > 0 ? STAT_TEMPLATES.rose : STAT_TEMPLATES.fell
  return template.render(who, statName(stat), how)
}

/** The line of a stat that Quark Drive, Protosynthesis or Booster Energy heightened. */
export const statHeightened = (who: Mon, stat: BoostID) =>
  STAT_TEMPLATES.heightened.render(who, statName(stat))

/** Haze's line: every stat stage back to 0. */
export const statChangesGone = () => STAT_TEMPLATES.changesGone.render()

export function statWontChange(who: Mon, stat: BoostID, direction: 'up' | 'down'): string {
  const template = direction === 'up' ? STAT_TEMPLATES.wontRise : STAT_TEMPLATES.wontFall
  return template.render(who, statName(stat))
}
