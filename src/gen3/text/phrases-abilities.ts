// Phrases for abilities that act through an activation or a transform (#171), the lines of the
// pinned expansion's scripts, each said inside the holder's pop-up. Hadron Engine and Orichalcum
// Pulse say their own line when their terrain or sun is up already
// (`BattleScript_HadronEngineActivatesInTerrain`, `BattleScript_OrichalcumPulseActivatesInSun`);
// Imposter says its line after Transform's animation (`BattleScript_ImposterActivates`).
import { toID } from '@pkmn/dex'

import { type Mon, nameAtStart, nameInside } from './names'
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
}

const A = ABILITY_TEMPLATES

/** The abilities that say a line of their own as they act, by the ability's id. */
const ACTED: Readonly<Record<string, (who: Mon) => string>> = {
  hadronengine: A.hadronEngineInTerrain.render,
  orichalcumpulse: A.orichalcumPulseInSun.render,
}

/** The line `who`'s ability says as it acts, if the game gives it one. */
export function abilityActed(who: Mon, ability: string): string | undefined {
  return ACTED[toID(ability)]?.(who)
}

/** `who` turned into a copy of `into` by Imposter. */
export const imposterTransformed = (who: Mon, into: Mon) => A.imposter.render(who, into)
