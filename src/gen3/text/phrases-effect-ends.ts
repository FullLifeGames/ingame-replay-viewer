// Phrases for the end of an effect on one Pokémon (plan §5): a Substitute that fades, confusion that
// ends, a partial trap that lets go and the like. The starts and acts are in `phrases-effects.ts`.
import { toID } from '@pkmn/dex'

import { effectWords } from '../../script/details'
import type { Effect } from '../../script/types'
import { heldEffectName, type Mon, moveName, nameAtStart, ownerAtStart } from './names'
import { type Line, start } from './phrases-effects'
import { isTrapping } from './phrases-hp'
import { ownPhrase, type Phrase, tagged } from './template'

export const EFFECT_END_TEMPLATES = {
  substituteFaded: tagged('STRINGID_PKMNSUBSTITUTEFADED', (who: Mon) => {
    return `${ownerAtStart(who)} substitute faded!`
  }),
  confusionEnded: tagged('STRINGID_PKMNHEALEDCONFUSION', start('snapped out of its confusion!')),
  seedShed: tagged('STRINGID_PKMNSHEDLEECHSEED', start('was freed from Leech Seed!')),
  encoreEnded: tagged('STRINGID_PKMNENCOREENDED', start('ended its encore!')),
  disableEnded: tagged('STRINGID_PKMNMOVEDISABLEDNOMORE', (who: Mon) => {
    return `${ownerAtStart(who)} move is no longer disabled!`
  }),
  unleashedEnergy: tagged('STRINGID_PKMNUNLEASHEDENERGY', start('unleashed its energy!')),
  // `BattleScript_IllusionOff`, after the hit that broke the disguise (#98).
  illusionWoreOff: tagged('STRINGID_ILLUSIONWOREOFF', (who: Mon) => {
    return `${nameAtStart(who)}'s illusion wore off!`
  }),
  // `BattleScript_MoveEffectStockpileWoreOff` (#197).
  stockpileWoreOff: tagged('STRINGID_STOCKPILEDEFFECTWOREOFF', (who: Mon) => {
    return `${ownerAtStart(who)} stockpiled effect wore off!`
  }),
  // `BattleScript_NeutralizingGasExits`, with no pop-up.
  neutralizingGasOver: tagged(
    'STRINGID_NEUTRALIZINGGASOVER',
    () => 'The effects of the neutralizing gas wore off!',
  ),
  freed: tagged('STRINGID_PKMNFREEDFROM', (who: Mon, move: string) => {
    return `${nameAtStart(who)} was freed from ${move}!`
  }),
  tookAttack: tagged('STRINGID_PKMNTOOKATTACK', (who: Mon, move: string) => {
    return `${nameAtStart(who)} took the ${move} attack!`
  }),
  // `BattleScript_BufferEndTurn`, as a timer ends at the turn's end; B_BUFF1 is the move (Taunt).
  bufferEnds: tagged('STRINGID_BUFFERENDS', (who: Mon, move: string) => {
    return `${ownerAtStart(who)} ${move} wore off!`
  }),
}

const T = EFFECT_END_TEMPLATES

const ENDS: Readonly<Record<string, Line>> = {
  substitute: T.substituteFaded.render,
  confusion: T.confusionEnded.render,
  leechseed: T.seedShed.render,
  encore: T.encoreEnded.render,
  disable: T.disableEnded.render,
  bide: T.unleashedEnergy.render,
  neutralizinggas: T.neutralizingGasOver.render,
  illusion: T.illusionWoreOff.render,
  stockpile: T.stockpileWoreOff.render,
}

/** The end lines that name the effect's move, by the effect's id. */
const ENDS_NAMING_MOVE: Readonly<Record<string, (who: Mon, move: string) => string>> = {
  futuresight: T.tookAttack.render,
  doomdesire: T.tookAttack.render,
  taunt: T.bufferEnds.render,
}

export function effectEnded(who: Mon, effect: Effect): Phrase {
  const namingMove = isTrapping(effect.name) ? T.freed.render : ENDS_NAMING_MOVE[toID(effect.name)]
  const text = namingMove ? namingMove(who, moveName(effect.name)) : ENDS[toID(effect.name)]?.(who)
  if (text !== undefined) return { text }
  const own = `${ownerAtStart(who)} ${heldEffectName(effect.name)} wore off!`
  return ownPhrase(own, `${effectWords(effect.name)} ending`)
}
