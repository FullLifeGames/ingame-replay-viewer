// Phrases for held items and abilities (plan §5). The expansion shows an ability by its pop-up,
// so most abilities have no line of their own.
import { effectWords } from '../../script/details'
import { toID } from '@pkmn/dex'

import type { Effect } from '../../script/types'
import { abilityName, itemName, type Mon, nameAtStart, nameInside, ownerAtStart } from './names'
import { ownPhrase, type Phrase, tagged, type Template } from './template'

export const ITEM_TEMPLATES = {
  stole: tagged('STRINGID_PKMNSTOLEITEM', (thief: Mon, victim: Mon, item: string) => {
    return `${nameAtStart(thief)} stole ${nameInside(victim)}'s ${item}!`
  }),
  obtained: tagged('STRINGID_PKMNOBTAINEDX', (who: Mon, item: string) => {
    return `${nameAtStart(who)} obtained ${item}.`
  }),
  // `BattleScript_FriskMsg`, inside the frisker's pop-up.
  frisked: tagged('STRINGID_FRISKACTIVATES', (who: Mon, item: string) => {
    return `${nameAtStart(who)} was frisked, revealing its ${item}!`
  }),
  knockedOff: tagged('STRINGID_PKMNKNOCKEDOFF', (user: Mon, target: Mon, item: string) => {
    return `${nameAtStart(user)} knocked off ${nameInside(target)}'s ${item}!`
  }),
  // `BattleScript_FlingMessage`, before Fling's animation.
  flung: tagged('STRINGID_PKMNFLUNG', (who: Mon, item: string) => {
    return `${nameAtStart(who)} flung its ${item}!`
  }),
  // `BattleScript_RedCardActivates`, before the attacker leaves.
  redCard: tagged('STRINGID_REDCARDACTIVATE', (who: Mon, attacker: Mon) => {
    return `${nameAtStart(who)} held up its Red Card against ${nameInside(attacker)}!`
  }),
  // `BattleScript_TryDestinyKnotAttacker` and `BattleScript_TryDestinyKnotTarget`, with the one in
  // love as B_DEF.
  destinyKnot: tagged('STRINGID_DESTINYKNOTACTIVATES', (who: Mon, item: string) => {
    return `${nameAtStart(who)} fell in love because of the ${item}!`
  }),
  airBalloon: tagged('STRINGID_AIRBALLOONFLOAT', (who: Mon) => {
    return `${nameAtStart(who)} floats in the air with its Air Balloon!`
  }),
  airBalloonPopped: tagged('STRINGID_AIRBALLOONPOP', (who: Mon) => {
    return `${nameAtStart(who)}'s Air Balloon popped!`
  }),
  actsFaster: tagged('STRINGID_CANACTFASTERTHANKSTO', (who: Mon, item: string) => {
    return `${nameAtStart(who)} can act faster than normal, thanks to its ${item}!`
  }),
  hungOn: tagged('STRINGID_PKMNHUNGONWITHX', (who: Mon, item: string) => {
    return `${nameAtStart(who)} hung on using its ${item}!`
  }),
  // `BattleScript_BerryReduceDmg`, after the hit that the berry weakened.
  berryWeakened: tagged('STRINGID_BERRYDMGREDUCES', (who: Mon, item: string) => {
    return `${nameAtStart(who)}'s ${item} lessened the damage it took!`
  }),
  // `BattleScript_GemActivates`, after the item's pop-up and animation, with the user as B_ATK.
  gemActivated: tagged('STRINGID_GEMACTIVATES', (who: Mon, item: string) => {
    return `The ${item} strengthened ${nameInside(who)}'s power!`
  }),
  // `BattleScript_EjectItemActivates`, for Eject Button and Eject Pack alike.
  ejected: tagged('STRINGID_EJECTBUTTONACTIVATE', (who: Mon, item: string) => {
    return `${nameAtStart(who)} is switched out with the ${item}!`
  }),
  whiteHerb: tagged('STRINGID_PKMNSITEMRESTOREDSTATUS', (who: Mon, item: string) => {
    return `${nameAtStart(who)} returned its stats to normal using its ${item}!`
  }),
  // `BattleScript_TraceActivates`, inside Trace's pop-up: `who` is the Pokémon traced.
  traced: tagged('STRINGID_PKMNTRACED', (who: Mon, ability: string) => {
    return `It traced ${nameInside(who)}'s ${ability}!`
  }),
  moldBreaker: tagged('STRINGID_MOLDBREAKERENTERS', (who: Mon) => {
    return `${nameAtStart(who)} breaks the mold!`
  }),
  teravolt: tagged('STRINGID_TERAVOLTENTERS', (who: Mon) => {
    return `${nameAtStart(who)} is radiating a bursting aura!`
  }),
  turboblaze: tagged('STRINGID_TURBOBLAZEENTERS', (who: Mon) => {
    return `${nameAtStart(who)} is radiating a blazing aura!`
  }),
  pressure: tagged('STRINGID_PRESSUREENTERS', (who: Mon) => {
    return `${nameAtStart(who)} is exerting its pressure!`
  }),
  // B_MSG_SWITCHIN_NEUTRALIZING_GAS in `gSwitchInAbilityStringIds`, inside the pop-up.
  neutralizingGas: tagged('STRINGID_NEUTRALIZINGGASENTERS', () => {
    return 'Neutralizing gas filled the area!'
  }),
  // `BattleScript_HadronEngineActivates`, inside the pop-up, in place of the terrain's own line.
  hadronEngine: tagged('STRINGID_HADRONENGINEACTIVATES', (who: Mon) => {
    return `${nameAtStart(who)} turned the ground into Electric Terrain, energizing its futuristic engine!`
  }),
  // `BattleScript_MummyActivates`, inside the pop-up the attacker's new ability overwrites.
  acquired: tagged('STRINGID_ATTACKERACQUIREDABILITY', (who: Mon, ability: string) => {
    return `${nameAtStart(who)} acquired ${ability}!`
  }),
}

const STEALS = new Set(['thief', 'covet'])

/** Trick and Switcheroo (EFFECT_TRICK) say each item by `gItemSwapStringIds`. */
const SWAPS = new Set(['trick', 'switcheroo'])

/** Focus Sash and Focus Band, which say their holder hung on (`BattleScript_HangedOnMsg`), by id. */
const HANGS_ON: ReadonlySet<string> = new Set(['focussash', 'focusband'])

/** Whether `item` says its holder hung on: Focus Sash, used up, and Focus Band, kept. */
export const hangsOn = (item: string) => HANGS_ON.has(toID(item))

/** `who` hung on using its `item`. */
export const hungOn = (who: Mon, item: string): Phrase => ({
  text: ITEM_TEMPLATES.hungOn.render(who, itemName(item)),
})

/**
 * The Air Balloon says its lines with no pop-up: as its holder comes in, and as a hit pops it
 * (`BattleScript_AirBalloonMsgInRet`, `BattleScript_AirBalloonMsgPop`). The log gives both with
 * no cause.
 */
const AIR_BALLOON = 'airballoon'

/** Thief and Covet take the item of the Pokémon of `[of]`. */
export const isSteal = (cause: Effect | undefined) =>
  cause !== undefined && STEALS.has(toID(cause.name))

/**
 * Frisk shows the item of the Pokémon it finds, and the log names its holder by `[of]`. Every other
 * ability that gives an item (Magician, Pickpocket, Pickup, Harvest) belongs to the one that gets it.
 */
export const isFrisk = (cause: Effect | undefined) =>
  cause !== undefined && toID(cause.name) === 'frisk'

/** Red Card names the attacker it sends away, which the log gives as the item's source. */
export const isRedCard = (item: string) => toID(item) === 'redcard'

/** Whether an item ended by `cause` was thrown by Fling. */
export const isFlung = (cause: Effect | undefined) =>
  cause !== undefined && toID(cause.name) === 'fling'

/** An item `who` now holds or shows; `source` is the Pokémon it came from. */
export function itemShown(
  who: Mon,
  item: string,
  cause: Effect | undefined,
  source: Mon | undefined,
): Phrase {
  const id = cause && toID(cause.name)
  const name = itemName(item)
  if (isSteal(cause) && source !== undefined) {
    return { text: ITEM_TEMPLATES.stole.render(who, source, name) }
  }
  if (id !== undefined && SWAPS.has(id)) return { text: ITEM_TEMPLATES.obtained.render(who, name) }
  if (isFrisk(cause)) return { text: ITEM_TEMPLATES.frisked.render(who, name) }
  if (cause === undefined && toID(item) === AIR_BALLOON) {
    return { text: ITEM_TEMPLATES.airBalloon.render(who) }
  }
  const by = cause === undefined ? '' : ` by ${effectWords(cause.name)}`
  return ownPhrase(`${ownerAtStart(who)} ${name} was revealed!`, `an item shown${by}`)
}

/** An item gone from `who` other than a berry eaten (its cure says it) or a silent end. */
export function itemRemoved(
  who: Mon,
  item: string,
  cause: Effect | undefined,
  source: Mon | undefined,
): Phrase {
  const name = itemName(item)
  if (cause && toID(cause.name) === 'knockoff' && source !== undefined) {
    return { text: ITEM_TEMPLATES.knockedOff.render(source, who, name) }
  }
  if (isFlung(cause)) return { text: ITEM_TEMPLATES.flung.render(who, name) }
  if (cause === undefined && toID(item) === AIR_BALLOON) {
    return { text: ITEM_TEMPLATES.airBalloonPopped.render(who) }
  }
  if (cause === undefined && hangsOn(item)) return hungOn(who, item)
  return ownPhrase(`${ownerAtStart(who)} ${name} was used up!`, `${effectWords(item)} used up`)
}

/** Whether an item ended by `cause` was a Gem that strengthened its holder's move. */
export const isGem = (cause: Effect | undefined) =>
  cause !== undefined && cause.kind === undefined && toID(cause.name) === 'gem'

/** The line of the Gem `item` that strengthened the move of `who`. */
export const gemActivated = (who: Mon, item: string): Phrase => ({
  text: ITEM_TEMPLATES.gemActivated.render(who, itemName(item)),
})

/** The berry `who` ate lessened the damage of the hit on it. */
export const berryWeakened = (who: Mon, item: string): Phrase => ({
  text: ITEM_TEMPLATES.berryWeakened.render(who, itemName(item)),
})

/** The line of a Pokémon that fell in love because of the item `item` its foe held. */
export const destinyKnotActivated = (who: Mon, item: string): Phrase => ({
  text: ITEM_TEMPLATES.destinyKnot.render(who, itemName(item)),
})

/**
 * The item `who` ate or held let it move first in its priority: the line after Custap Berry's
 * pop-up and animation, and after Quick Claw's (`BattleScript_QuickClawActivation`).
 */
export const actedFaster = (who: Mon, item: string): Phrase => ({
  text: ITEM_TEMPLATES.actsFaster.render(who, itemName(item)),
})

/**
 * The items that switch their holder out as they are used up, by id: the ones of
 * HOLD_EFFECT_EJECT_BUTTON and HOLD_EFFECT_EJECT_PACK in the pinned expansion
 * (`scripts/gen3-text-sets.test.ts`).
 */
export const EJECTS: ReadonlySet<string> = new Set(['ejectbutton', 'ejectpack'])

/** Whether `item` switches its holder out as it is used up. */
export const ejects = (item: string) => EJECTS.has(toID(item))

/** `who` held up its Red Card against `attacker`. */
export const heldUpRedCard = (who: Mon, attacker: Mon): Phrase => ({
  text: ITEM_TEMPLATES.redCard.render(who, attacker),
})

/** The item `who` used up switches it out. */
export const ejected = (who: Mon, item: string): Phrase => ({
  text: ITEM_TEMPLATES.ejected.render(who, itemName(item)),
})

/**
 * Lowered stages back to 0: by the item `who` used up just before (White Herb), or else in a line
 * of ours.
 */
export function loweredStatsReset(who: Mon, item: string | undefined): Phrase {
  if (item !== undefined) return { text: ITEM_TEMPLATES.whiteHerb.render(who, itemName(item)) }
  return ownPhrase(
    `${nameAtStart(who)} returned its lowered stats to normal!`,
    'lowered stats reset',
  )
}

/** The lines abilities add to their pop-ups, by the ability's id. */
const SHOWN: Readonly<Record<string, (who: Mon) => string>> = {
  pressure: ITEM_TEMPLATES.pressure.render,
  moldbreaker: ITEM_TEMPLATES.moldBreaker.render,
  teravolt: ITEM_TEMPLATES.teravolt.render,
  turboblaze: ITEM_TEMPLATES.turboblaze.render,
  neutralizinggas: ITEM_TEMPLATES.neutralizingGas.render,
}

/** The line an ability adds to its pop-up, if it has one. */
export function abilityShown(who: Mon, ability: string): string | undefined {
  return SHOWN[toID(ability)]?.(who)
}

/** Trace's line: it took `ability` from `from`. */
export const abilityTraced = (from: Mon, ability: string): string =>
  ITEM_TEMPLATES.traced.render(from, abilityName(ability))

/**
 * The abilities that say a line of their own as they start a terrain, by the ability's id: the
 * ones whose terrain script in the pinned expansion prints no STRINGID_TERRAINBECOMES* line
 * (`scripts/gen3-text-sets.test.ts`).
 */
export const TERRAIN_SETTERS: Readonly<Record<string, Template<[Mon]>>> = {
  hadronengine: ITEM_TEMPLATES.hadronEngine,
}

/** The line `who`'s ability says as it starts a terrain, if it says its own. */
export function terrainByAbility(who: Mon, ability: string): string | undefined {
  return TERRAIN_SETTERS[toID(ability)]?.render(who)
}

/**
 * The abilities that say their line as they pass themselves on to the Pokémon they took: the ones
 * the pinned expansion sends to `BattleScript_MummyActivates` (`scripts/gen3-text-sets.test.ts`).
 */
export const ACQUIRED: ReadonlySet<string> = new Set(['lingeringaroma', 'mummy'])

/** The line an ability says as it takes the place of `who`'s own, if it has one. */
export function abilityAcquired(who: Mon, ability: string): string | undefined {
  if (!ACQUIRED.has(toID(ability))) return undefined
  return ITEM_TEMPLATES.acquired.render(who, abilityName(ability))
}

/** An ability the expansion lacks has no pop-up; this line of ours stands in for it. */
export function abilityAsText(who: Mon, ability: string): string {
  return `${ownerAtStart(who)} ${abilityName(ability)} took effect!`
}
