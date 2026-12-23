import type { Battle } from '@pkmn/client'
import { Dex, toID } from '@pkmn/dex'
import type { Protocol } from '@pkmn/protocol'

import type { LogLine } from './lines'
import { appearedPokemon, effectOf, isRevivalBlessing, placeOf, refInSlot } from './refs'
import type { Before } from './rules/index'
import { isSheetLine } from './sheets'
import type { DropReason } from './types'

type NamedPlayerArgs = Extract<Protocol.Args['|player|'], { length: 5 }>

// Lines the game never shows, by protocol key. `||`, `|player|` and the failing reasons
// (`unknown`, `unsupported`) need more than the key and are decided below or in the build.
const REASONS: Partial<Record<Protocol.ArgName, DropReason>> = {
  '|done|': 'spacer',
  '|t:|': 'timestamp',
  '|:|': 'timestamp',
  '|chat|': 'chat',
  '|c:|': 'chat',
  '|join|': 'chat',
  '|leave|': 'chat',
  '|name|': 'chat',
  '|inactive|': 'timer',
  '|inactiveoff|': 'timer',
  '|rule|': 'rule',
  '|gametype|': 'metadata',
  '|gen|': 'metadata',
  '|tier|': 'metadata',
  '|rated|': 'metadata',
  '|seed|': 'metadata',
  '|badge|': 'metadata',
  '|upkeep|': 'upkeep',
  '|raw|': 'room',
  '|html|': 'room',
  '|uhtml|': 'room',
  '|uhtmlchange|': 'room',
  '|error|': 'room',
  '|bigerror|': 'room',
  '|chatmsg|': 'room',
  '|chatmsg-raw|': 'room',
  '|hidelines|': 'room',
  '|unlink|': 'room',
  '|notify|': 'room',
  '|warning|': 'room',
  '|-hint|': 'hint',
  '|debug|': 'debug',
  // Team Preview, which a format can add as a rule: the intro's balls show each team, and the
  // page lists both teams from the script's `preview` (#87).
  '|clearpoke|': 'preview',
  '|poke|': 'preview',
  '|teampreview|': 'preview',
  '|updatepoke|': 'preview',
  '|custom|': 'format',
  // The client keeps the volatile; the next turn's `|cant|…|recharge` says it.
  '|-mustrecharge|': 'state',
  // The `detailschange` right before says the change, which plays at that line (#203).
  '|-primal|': 'state',
  '|-burst|': 'state',
}

/**
 * The one-turn effects whose `|-singleturn|` line the game never shows, by the effect's id. Roost
 * alone: its heal line says the move, the client keeps the volatile, and the game prints nothing
 * for the turn without its Flying type. A set of names, since @pkmn's data tells no effect the
 * game says from one it keeps silent.
 */
const STATE_SINGLE_TURNS: ReadonlySet<string> = new Set(['roost'])

/** Whether `line` is a one-turn effect the game keeps silent, such as Roost's. */
function isStateSingleTurn({ key, args: [, , effect] }: LogLine): boolean {
  if (key !== '|-singleturn|' || typeof effect !== 'string') return false
  return STATE_SINGLE_TURNS.has(toID(effectOf(effect).name))
}

/**
 * Whether @pkmn/dex names `species` a Mega. Champions' Megas of Tatsugiri and Meowstic carry no
 * `isMega`; their forme names the Mega, as `Curly-Mega` and `F-Mega` (#168).
 */
function isMegaSpecies(species: string): boolean {
  const { isMega, forme } = Dex.species.get(species)
  return isMega === true || forme.split('-').includes('Mega')
}

/**
 * Whether `line` is a `detailschange` the game never shows (#125). Showdown writes a Mega's
 * details before its `-mega` line, which plays the change, and turns a fainted Mega back
 * (`[silent]`) for the team list, which the game never shows. The species is the details' text
 * before the first comma.
 */
function isStateDetailsChange({ key, args: [, , details], kwArgs }: LogLine): boolean {
  if (key !== '|detailschange|' || typeof details !== 'string') return false
  if ('silent' in kwArgs) return true
  const [species = ''] = details.split(',')
  return isMegaSpecies(species)
}

/** A `|player|` line that names its player, as the intro shows it. */
export function isNamedPlayer(args: Protocol.ArgType): args is NamedPlayerArgs {
  return args[0] === 'player' && typeof args[2] === 'string' && args[2] !== ''
}

/**
 * The reason a known line is a dropped line, or undefined for a line a rule shows. `started`
 * tells whether `|start` has passed: a player line after it is a reconnect, not the intro.
 */
export function dropReasonOf(line: LogLine, started: boolean): DropReason | undefined {
  if (line.key === '||') {
    return line.text === '' ? 'spacer' : 'room'
  }
  if (line.key === '|player|') {
    if (started) return 'rejoin'
    return isNamedPlayer(line.args) ? undefined : 'room'
  }
  if (isStateSingleTurn(line) || isStateDetailsChange(line)) {
    return 'state'
  }
  return line.key && dropReasonOfKind(line.key)
}

/**
 * Whether `line` heals by Revival Blessing a Pokémon the log never showed: a hidden Zoroark, or a
 * team member the log names by a name it never showed. The client cannot follow it, and the game
 * shows the revival later, when the Pokémon comes in.
 */
function isUnseenRevival(battle: Battle, { key, args: [, ident], kwArgs }: LogLine): boolean {
  const cause = 'from' in kwArgs ? kwArgs.from : undefined
  if (key !== '|-heal|' || typeof ident !== 'string' || typeof cause !== 'string') return false
  return isRevivalBlessing(effectOf(cause).name) && !appearedPokemon(battle, ident)
}

/** The reason `line` is a state the game shows later or not at all, before the client reads it. */
export const dropReasonBeforeClient = (battle: Battle, line: LogLine): DropReason | undefined =>
  isUnseenRevival(battle, line) ? 'state' : undefined

/**
 * The reason `line` is a state after the client read it: Illusion's end where no disguise stands,
 * because the disguise fainted under Gastro Acid and the log wrote no end for it.
 */
export function dropReasonAfterClient(
  battle: Battle,
  before: Before,
  { key, args: [, ident], index }: LogLine,
): DropReason | undefined {
  if (key !== '|replace|' || typeof ident !== 'string') return undefined
  const pokemon = appearedPokemon(battle, ident)
  if (!pokemon) return undefined
  const who = refInSlot(pokemon, ident, index)
  return before.active[who.side][placeOf(who)] ? undefined : 'state'
}

/**
 * The reason a line of a kind @pkmn/protocol does not know is a dropped line: an open team sheet
 * (`|showteam|`) shows a team before the battle, as Team Preview does.
 */
export const dropReasonOutsideProtocol = (line: LogLine): DropReason =>
  isSheetLine(line) ? 'preview' : 'unknown'

/** Why every line of a kind is a dropped line, or undefined when the kind alone does not say. */
export function dropReasonOfKind(key: Protocol.ArgName): DropReason | undefined {
  return REASONS[key]
}
