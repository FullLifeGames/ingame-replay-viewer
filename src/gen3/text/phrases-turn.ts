// Phrases for effects that last one turn or until their holder's next move, and for the moves
// they keep off (plan §5): Protect, with Max Guard on its lines, Endure, Focus Punch's focus,
// Snatch, Destiny Bond, Grudge, Safeguard, and what helps an ally (#160): Follow Me, Rage Powder,
// Helping Hand, and the side protections Wide Guard, Quick Guard, Mat Block and Crafty Shield.
import { effectWords } from '../../script/details'
import { toID } from '@pkmn/dex'

import { isMaxGuard } from '../../script/max-guard'
import type { Effect } from '../../script/types'
import { heldEffectName, type Mon, moveName, nameAtStart, nameInside, teamInside } from './names'
import { type Line, start } from './phrases-effects'
import { terrainBlocked } from './phrases-field'
import { ownPhrase, type Phrase, tagged } from './template'

export const TURN_TEMPLATES = {
  protected: tagged('STRINGID_PKMNPROTECTEDITSELF', start('protected itself!')),
  protecting: tagged('STRINGID_PKMNPROTECTEDITSELF2', start('protected itself!')),
  braced: tagged('STRINGID_PKMNBRACEDITSELF', start('braced itself!')),
  focusing: tagged('STRINGID_PKMNTIGHTENINGFOCUS', start('is tightening its focus!')),
  // `BattleScript_EffectDestinyBond` and `BattleScript_EffectGrudge`, with the user as B_ATK.
  hopingToTakeFoe: tagged(
    'STRINGID_PKMNTRYINGTOTAKEFOE',
    start('is hoping to take its attacker down with it!'),
  ),
  grudge: tagged('STRINGID_PKMNWANTSGRUDGE', start('wants its target to bear a grudge!')),
  dynamaxBlocked: tagged(
    'STRINGID_MOVEBLOCKEDBYDYNAMAX',
    () => 'The move was blocked by the power of Dynamax!',
  ),
  // `BattleScript_SafeguardProtected`, with the Pokémon Safeguard guards as B_SCR.
  safeguarded: tagged('STRINGID_PKMNUSEDSAFEGUARD', start('is protected by Safeguard!')),
  // `BattleScript_EffectSnatch`, with the user as B_ATK.
  waitsForTarget: tagged(
    'STRINGID_PKMNWAITSFORTARGET',
    start('is waiting for a target to make a move!'),
  ),
  // `BattleScript_EffectAllySwitch`, with the user as B_ATK and its ally as B_SCR.
  switchedPlaces: tagged('STRINGID_ALLYSWITCHPOSITION', (user: Mon, ally: Mon) => {
    return `${nameAtStart(user)} and ${nameInside(ally)} switched places!`
  }),
  // `BattleScript_EffectFollowMe`, Rage Powder's too, with the user as B_DEF.
  centerOfAttention: tagged(
    'STRINGID_PKMNCENTERATTENTION',
    start('became the center of attention!'),
  ),
  // `BattleScript_EffectHelpingHand`, with the user as B_ATK and its ally as B_DEF.
  readyToHelp: tagged('STRINGID_PKMNREADYTOHELP', (user: Mon, ally: Mon) => {
    return `${nameAtStart(user)} is ready to help ${nameInside(ally)}!`
  }),
  // B_MSG_PROTECTED_TEAM in `gProtectLikeUsedStringIds` (`BattleScript_EffectProtect`).
  protectsTeam: tagged('STRINGID_PROTECTEDTEAM', (move: string, team: string) => {
    return `${move} now protects ${team} side!`
  }),
}

const E = TURN_TEMPLATES

/** Ally Switch's line: its user and the ally it changed places with. */
export const switchedPlaces = E.switchedPlaces.render

const PROTECT = toID('Protect')

/**
 * The id whose lines `effect` says. Max Guard is `EFFECT_PROTECT` (`src/data/moves_info.h`), so it
 * says Protect's lines.
 */
const idOf = (effect: Effect) => (isMaxGuard(effect.name) ? PROTECT : toID(effect.name))

/** The line of an effect on `who`; `source` is the ally it comes from, if the log names one. */
type TurnLine = (who: Mon, effect: Effect, source?: Mon) => string | undefined

/** The protections of a side, which say `B_MSG_PROTECTED_TEAM` as they are set (`GetProtectType`). */
export const SIDE_PROTECTIONS = ['wideguard', 'quickguard', 'matblock', 'craftyshield']

const protectsSide: TurnLine = ({ side }, { name }) =>
  E.protectsTeam.render(moveName(name), teamInside(side))

const SINGLE_TURN: Readonly<Record<string, TurnLine>> = {
  protect: E.protecting.render,
  endure: E.braced.render,
  focuspunch: E.focusing.render,
  snatch: E.waitsForTarget.render,
  followme: E.centerOfAttention.render,
  ragepowder: E.centerOfAttention.render,
  helpinghand: (who, _, source) => source && E.readyToHelp.render(source, who),
  ...Object.fromEntries(SIDE_PROTECTIONS.map((id) => [id, protectsSide])),
}

/** An effect that lasts the turn, such as Protect, or `source`'s Helping Hand. */
export function singleTurn(who: Mon, effect: Effect, source?: Mon): Phrase {
  const text = SINGLE_TURN[idOf(effect)]?.(who, effect, source)
  if (text !== undefined) return { text }
  const own = `${nameAtStart(who)} is ready with ${heldEffectName(effect.name)}!`
  return ownPhrase(own, `${effectWords(effect.name)} for one turn`)
}

const SINGLE_MOVE: Readonly<Record<string, Line>> = {
  destinybond: E.hopingToTakeFoe.render,
  grudge: E.grudge.render,
}

/** Effects the game starts without a line: Rage says its line as a hit raises Attack. */
const SILENT_SINGLE_MOVE: ReadonlySet<string> = new Set(['rage'])

/** An effect that lasts until `who` moves again, or undefined where the game says nothing. */
export function singleMove(who: Mon, effect: Effect): Phrase | undefined {
  const id = toID(effect.name)
  if (SILENT_SINGLE_MOVE.has(id)) return undefined
  const text = SINGLE_MOVE[id]?.(who)
  if (text !== undefined) return { text }
  const own = `${nameAtStart(who)} readied ${heldEffectName(effect.name)}!`
  return ownPhrase(own, `${effectWords(effect.name)} until the next move`)
}

/**
 * The moves whose block says Protect's line (`BattleScript_TargetProtected`): Protect itself and
 * the protections of a side, which `GetProtectType` counts to the same family.
 */
const PROTECTING: ReadonlySet<string> = new Set([PROTECT, ...SIDE_PROTECTIONS])

/** Whether a block by `effect` plays `BattleScript_TargetProtected`: its shield (#203) and its line. */
export const isProtecting = (effect: Effect): boolean => PROTECTING.has(idOf(effect))

/** A move `who` kept off, such as by Protect, Safeguard or a terrain. */
export function blocked(who: Mon, effect: Effect): Phrase {
  if (isProtecting(effect)) return { text: E.protected.render(who) }
  if (idOf(effect) === 'dynamax') return { text: E.dynamaxBlocked.render() }
  if (idOf(effect) === 'safeguard') return { text: E.safeguarded.render(who) }
  const terrain = terrainBlocked(who, effect)
  if (terrain !== undefined) return { text: terrain }
  const own = `${nameAtStart(who)} was protected by ${heldEffectName(effect.name)}!`
  return ownPhrase(own, `a block by ${effectWords(effect.name)}`)
}
