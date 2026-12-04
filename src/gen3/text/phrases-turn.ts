// Phrases for effects that last one turn or until their holder's next move, and for the moves
// they keep off (plan §5): Protect, with Max Guard on its lines, Endure, Focus Punch's focus,
// Snatch, Destiny Bond, Grudge, Safeguard.
import { toID } from '@pkmn/dex'

import { isMaxGuard } from '../../script/max-guard'
import type { Effect } from '../../script/types'
import { held, type Mon, nameAtStart, nameInside } from './names'
import { type Line, start } from './phrases-effects'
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

const SINGLE_TURN: Readonly<Record<string, Line>> = {
  protect: E.protecting.render,
  endure: E.braced.render,
  focuspunch: E.focusing.render,
  snatch: E.waitsForTarget.render,
}

/** An effect that lasts the turn, such as Protect or Focus Punch's focus. */
export function singleTurn(who: Mon, effect: Effect): Phrase {
  const text = SINGLE_TURN[idOf(effect)]?.(who)
  if (text !== undefined) return { text }
  const own = `${nameAtStart(who)} is ready with ${held(effect.name)}!`
  return ownPhrase(own, `${effect.name} for one turn`)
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
  const own = `${nameAtStart(who)} readied ${held(effect.name)}!`
  return ownPhrase(own, `${effect.name} until the next move`)
}

/** A move `who` kept off, such as by Protect or Safeguard. */
export function blocked(who: Mon, effect: Effect): Phrase {
  const id = idOf(effect)
  if (id === PROTECT) return { text: E.protected.render(who) }
  if (id === 'safeguard') return { text: E.safeguarded.render(who) }
  const own = `${nameAtStart(who)} was protected by ${held(effect.name)}!`
  return ownPhrase(own, `a block by ${effect.name}`)
}
