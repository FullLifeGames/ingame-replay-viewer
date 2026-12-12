// Phrases for abilities that act through an activation or a transform (#171), the lines of the
// pinned expansion's scripts, each said inside the holder's pop-up. Hadron Engine and Orichalcum
// Pulse say their own line when their terrain or sun is up already
// (`BattleScript_HadronEngineActivatesInTerrain`, `BattleScript_OrichalcumPulseActivatesInSun`);
// Imposter says its line after Transform's animation (`BattleScript_ImposterActivates`). The
// lasting form changes say theirs around the change (#171): Battle Bond's two lines
// (`BattleScript_BattleBondActivatesOnMoveEndAttacker`), Disguise's busted line
// (`BattleScript_BattlerFormChangeDisguise`), and Zero to Hero's at the next switch-in
// (`BattleScript_ZeroToHeroActivates`). Quark Drive and Protosynthesis say the terrain's or the
// sun's line, and Booster Energy its own (#197).
import { toID } from '@pkmn/dex'

import { abilityName, itemName, type Mon, nameAtStart, nameInside, ownerAtStart } from './names'
import { tagged } from './template'

export const ABILITY_TEMPLATES = {
  // The holder as B_SCR.
  hadronEngineInTerrain: tagged('STRINGID_HADRONENGINEACTIVATESINTERRAIN', (who: Mon) => {
    return `${nameAtStart(who)} used the Electric Terrain to energize its futuristic engine!`
  }),
  orichalcumPulseInSun: tagged('STRINGID_ORICHALCUMPULSEACTIVATESINSUN', (who: Mon) => {
    return `${nameAtStart(who)} basked in the sunlight, sending its ancient pulse into a frenzy!`
  }),
  // The holder as B_ATK and the Pokémon it copies as B_DEF.
  imposter: tagged('STRINGID_IMPOSTERTRANSFORM', (who: Mon, into: Mon) => {
    return `${nameAtStart(who)} transformed into ${nameInside(into)}!`
  }),
  // The holder as B_ATK.
  bondCharged: tagged('STRINGID_ATTACKERBECAMEFULLYCHARGED', (who: Mon) => {
    return `${nameAtStart(who)} became fully charged due to its bond with its trainer!`
  }),
  bondChanged: tagged('STRINGID_ATTACKERBECAMEASHSPECIES', (who: Mon) => {
    return `${nameAtStart(who)} became Ash-Greninja!`
  }),
  // The holder as B_SCR.
  disguiseBusted: tagged('STRINGID_PKMNDISGUISEWASBUSTED', (who: Mon) => {
    return `${ownerAtStart(who)} disguise was busted!`
  }),
  // The holder as B_SCR, named inside the line; the lines come after its pop-up (#197).
  quarkDrive: tagged('STRINGID_ELECTRICTERRAINACTIVATEDABILITY', (who: Mon) => {
    return `The Electric Terrain activated ${nameInside(who)}'s Quark Drive!`
  }),
  protosynthesis: tagged('STRINGID_SUNLIGHTACTIVATEDABILITY', (who: Mon) => {
    return `The harsh sunlight activated ${nameInside(who)}'s Protosynthesis!`
  }),
  boosterEnergy: tagged(
    'STRINGID_BOOSTERENERGYACTIVATES',
    (who: Mon, item: string, ability: string) => {
      return `${nameAtStart(who)} used its ${item} to activate ${ability}!`
    },
  ),
  zeroToHero: tagged('STRINGID_ZEROTOHEROTRANSFORMATION', (who: Mon) => {
    return `${nameAtStart(who)} underwent a heroic transformation!`
  }),
}

const A = ABILITY_TEMPLATES

/** The abilities that say a line of their own as they act, by the ability's id. */
const ACTED: Readonly<Record<string, (who: Mon) => string>> = {
  hadronengine: A.hadronEngineInTerrain.render,
  orichalcumpulse: A.orichalcumPulseInSun.render,
  zerotohero: A.zeroToHero.render,
}

/** The line `who`'s ability says as it acts, if the game gives it one. */
export function abilityActed(who: Mon, ability: string): string | undefined {
  return ACTED[toID(ability)]?.(who)
}

/** The line of the terrain or the sun that woke `who`'s Quark Drive or Protosynthesis. */
export const paradoxActivated = (who: Mon, ability: string) =>
  toID(ability) === 'quarkdrive' ? A.quarkDrive.render(who) : A.protosynthesis.render(who)

/** `who` used its `item` to activate `ability`. */
export const boosterActivated = (who: Mon, item: string, ability: string) =>
  A.boosterEnergy.render(who, itemName(item), abilityName(ability))

/** `who` turned into a copy of `into` by Imposter. */
export const imposterTransformed = (who: Mon, into: Mon) => A.imposter.render(who, into)

/** Battle Bond's lines before and after Greninja's change: fully charged, then Ash-Greninja. */
export const bondLines = (who: Mon): readonly [string, string] => [
  A.bondCharged.render(who),
  A.bondChanged.render(who),
]

/** `who`'s disguise was busted (Mimikyu). */
export const disguiseBusted = (who: Mon) => A.disguiseBusted.render(who)
