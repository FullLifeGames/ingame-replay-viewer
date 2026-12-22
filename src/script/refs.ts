// How the battle script names sides, Pokémon, HP and effects. The only place that knows
// which player is near.

import type { Battle, Side as ClientSide, Pokemon } from '@pkmn/client'
import type { StatusName } from '@pkmn/data'
import { toID } from '@pkmn/dex'
import { Protocol } from '@pkmn/protocol'

import { faintedPlacesOf, teamIndexOf } from './client'
import { ScriptError } from './errors'
import { placeOf, POSITIONS } from './places'
import type { Effect, HpFraction, PlacedRef, Player, Side } from './types'

/** Whether `name` is Revival Blessing, in whatever spelling the log gave it. */
export const isRevivalBlessing = (name: string | undefined): boolean =>
  name !== undefined && toID(name) === 'revivalblessing'

/** The player each side shows, by the player who is near. */
const PLAYERS: Readonly<Record<Player, Readonly<Record<Side, Player>>>> = {
  p1: { near: 'p1', far: 'p2' },
  p2: { near: 'p2', far: 'p1' },
}

/** The player who is near, by battle; player 1 in a battle nobody turned. */
const nearPlayers = new WeakMap<Battle, Player>()

/** `battle` with `near` on the near side. */
export function seenBy(battle: Battle, near: Player): Battle {
  nearPlayers.set(battle, near)
  return battle
}

const playersOf = (battle: Battle) => PLAYERS[nearPlayers.get(battle) ?? 'p1']

/** The side of a player (`p1`, `p2`) at log line `at`. */
export function sideOf(battle: Battle, player: string, at: number): Side {
  const { near, far } = playersOf(battle)
  if (player === near) return 'near'
  if (player === far) return 'far'
  throw new ScriptError(at, `player ${player} has no side in a battle of two players`)
}

/** The side of a side the client tracks; `n` counts players from 0, `id` holds a name. */
function sideOfClient(side: ClientSide, at: number): Side {
  return sideOf(side.battle, `p${String(side.n + 1)}`, at)
}

/** One value per side, read from the client's side of that side's player. */
export function bySide<T>(battle: Battle, read: (side: ClientSide) => T): Record<Side, T> {
  const { near, far } = playersOf(battle)
  return { near: read(battle[near]), far: read(battle[far]) }
}

/** The rules read a Pokémon's place from here; the rule lives in places.ts. */
export { placeOf }

/** The letters a log ident names the same places by (`p2b: Zapdos`). */
const SLOTS: readonly string[] = ['a', 'b']

/** A Pokémon the client tracks, with the position of `place`, which only a double names. */
function refInPlace(pokemon: Pokemon, place: number, at: number): PlacedRef {
  const { side } = pokemon
  const ref = { side: sideOfClient(side, at), index: teamIndexOf(pokemon) }
  const position = side.battle.gameType === 'doubles' ? POSITIONS[place] : undefined
  return position === undefined ? ref : { ...ref, position }
}

/** A Pokémon the client tracks, where the client has it stand now. */
export function refOfPokemon(pokemon: Pokemon, at: number): PlacedRef {
  return refInPlace(pokemon, pokemon.side.active.indexOf(pokemon), at)
}

/**
 * A Pokémon the client tracks, in the slot a log ident names: the client has emptied the place of
 * a Pokémon that fainted or was sent back.
 */
export function refInSlot(pokemon: Pokemon, ident: string, at: number): PlacedRef {
  return refInPlace(pokemon, SLOTS.indexOf(ident.charAt(2)), at)
}

/** The side of an ident that names no slot (`p2: Zoroark`): its Pokémon fainted or sits out. */
const sideOffField = (battle: Battle, ident: string): ClientSide | undefined =>
  battle.sides.find(({ n }) => ident.startsWith(`p${String(n + 1)}: `))

/** The team member an ident that names no slot names, once it has appeared. */
const memberOffField = (battle: Battle, ident: string): Pokemon | undefined =>
  sideOffField(battle, ident)?.team.find(({ originalIdent }) => originalIdent === ident)

/** The Pokémon a log ident names, or undefined when the log never showed one by that name. */
export function appearedPokemon(battle: Battle, ident: string): Pokemon | undefined {
  const pokemon = battle.getPokemon(ident as Protocol.PokemonIdent) ?? memberOffField(battle, ident)
  const { name } = Protocol.parsePokemonIdent(ident as Protocol.PokemonIdent)
  return pokemon?.name === name ? pokemon : undefined
}

/**
 * The client's Pokémon for a log ident (`p2a: Fantasy Meadow`). The client hands back whoever
 * is active in the named slot, so the name is checked as well.
 *
 * For an empty slot the client takes any Pokémon of that name and moves it there. After a disguised
 * Zoroark has fainted, that can be the one it copied, which still stands beside the empty slot: it
 * keeps its place.
 *
 * For an ident that names no slot the client passes over a Pokémon in place. A disguise of the one
 * named can stand there, which is the same team member.
 */
export function pokemonOf(battle: Battle, ident: string, at: number): Pokemon {
  const pokemon = appearedPokemon(battle, ident)
  if (pokemon === undefined) throw new ScriptError(at, `no Pokémon "${ident}" has appeared`)
  const place = pokemon.side.active.indexOf(pokemon)
  if (place !== -1) pokemon.slot = place
  return pokemon
}

/** The team member a log ident names. */
export function refOf(battle: Battle, ident: string, at: number): PlacedRef {
  return refInSlot(pokemonOf(battle, ident, at), ident, at)
}

/**
 * The Pokémon that a `|faint|` line names. The client has emptied its place by now, and by the name
 * alone it takes the first team member of it, which is the wrong one of two alike side by side
 * (#225): the one the client fainted in the place the ident names is the one.
 */
export function faintedRef(battle: Battle, ident: string, at: number): PlacedRef {
  const place = SLOTS.indexOf(ident.charAt(2))
  const side = battle.sides.find(({ n }) => ident.startsWith(`p${String(n + 1)}`))
  const pokemon = side && faintedPlacesOf(side)[place]
  const { name } = Protocol.parsePokemonIdent(ident as Protocol.PokemonIdent)
  return pokemon?.name === name ? refInSlot(pokemon, ident, at) : refOf(battle, ident, at)
}

/** The Pokémon `active` has standing in a slot the log names alone (`p2b`). */
export function refStandingIn(
  battle: Battle,
  active: Readonly<Record<Side, readonly (Pokemon | null)[]>>,
  slot: string,
  at: number,
): PlacedRef {
  const place = SLOTS.indexOf(slot.charAt(2))
  const pokemon = active[sideOf(battle, slot.slice(0, 2), at)][place]
  if (!pokemon) throw new ScriptError(at, `no Pokémon stands in ${slot}`)
  return refInPlace(pokemon, place, at)
}

/** The Pokémon in place on the other side from the Pokémon a log ident names. */
export function foesInPlace(battle: Battle, ident: string, at: number): Pokemon[] {
  const { active } = pokemonOf(battle, ident, at).side.foe
  return active.filter((foe): foe is Pokemon => foe !== null)
}

/** The team member an optional ident names; a move without a target gives `''` or `null`. */
export function refIfAny(
  battle: Battle,
  ident: string | undefined,
  at: number,
): PlacedRef | undefined {
  return ident === undefined || ident === '' || ident === 'null'
    ? undefined
    : refOf(battle, ident, at)
}

/**
 * The team member a move aims at. A move at an empty slot names the Pokémon that fainted there, and
 * a disguised Zoroark by its own name. The battle script knows it by its disguise. Showdown aims at
 * the side's first empty place, left before right, so the target is the Pokémon that fainted last
 * in it (#199).
 */
export function targetOf(
  battle: Battle,
  ident: string | undefined,
  at: number,
): PlacedRef | undefined {
  const side = sideOffField(battle, ident ?? '')
  if (ident === undefined || side === undefined || memberOffField(battle, ident)) {
    return refIfAny(battle, ident, at)
  }
  const fainted = faintedPlacesOf(side)
  const place = side.active.findIndex((standing, i) => !standing && fainted[i]?.fainted)
  const pokemon = fainted[place] ?? side.lastPokemon
  if (place !== -1 && pokemon) return refInPlace(pokemon, place, at)
  return pokemon?.fainted ? refInSlot(pokemon, ident, at) : refIfAny(battle, ident, at)
}

/** The side a side ident names (`p1: A Welcome Guest`). */
export function sideOfArg(battle: Battle, ident: string, at: number): Side {
  return sideOf(battle, ident.split(':', 1)[0] ?? '', at)
}

/** A count from the log (`|turn|12`, `|teamsize|p1|6`). */
export function numberOf(text: string, at: number): number {
  const value = Number(text)
  if (text === '' || !Number.isInteger(value)) {
    throw new ScriptError(at, `"${text}" is not a whole number`)
  }
  return value
}

interface Health {
  readonly hp: HpFraction
  readonly status?: StatusName
}

/**
 * HP and status from a log HP string (`71/100 par`, `0 fnt`). A faint gives no scale of its
 * own and takes `max` from the Pokémon's last known HP.
 */
export function healthOf(hpStatus: string, max: number, at: number): Health {
  // parseHealth leaves `hp` as given when it cannot read a number, so NaN marks that case.
  const health = Protocol.parseHealth(hpStatus as Protocol.PokemonHPStatus, {
    hp: Number.NaN,
    maxhp: max,
    hpcolor: '',
  })
  if (health === null || !Number.isFinite(health.hp)) {
    throw new ScriptError(at, `the HP string "${hpStatus}" does not parse`)
  }
  const hp = { hp: health.hp, max: health.maxhp }
  return health.status === undefined ? { hp } : { hp, status: health.status }
}

/** An effect from a log name such as `item: Leftovers`; a bare name has no kind. */
export function effectOf(name: string): Effect {
  const { name: effect, type } = Protocol.parseEffect(name)
  return type === undefined ? { name: effect } : { name: effect, kind: type }
}

interface CauseArgs {
  readonly from?: string | undefined
  readonly of?: string | undefined
}

interface Cause {
  readonly cause?: Effect
  readonly source?: PlacedRef
}

/** What `[from]` and `[of]` name, as fields to spread into an event. */
export function causeOf(kwArgs: CauseArgs, battle: Battle, at: number): Cause {
  const { from, of } = kwArgs
  return {
    ...(from ? { cause: effectOf(from) } : {}),
    ...(of ? { source: refOf(battle, of, at) } : {}),
  }
}

/** The flags among `names` that a line sets, such as `[miss]` or `[silent]`, as fields. */
export function flagsOf<K extends string>(
  kwArgs: Partial<Record<K, unknown>>,
  names: readonly K[],
): Partial<Record<K, true>> {
  const flags: Partial<Record<K, true>> = {}
  for (const name of names.filter((flag) => kwArgs[flag])) {
    flags[name] = true
  }
  return flags
}

/**
 * The mark of a status Z-Move's Z effect (`[zeffect]`, Showdown's `runZPower`), which the game
 * plays before the move: a raise, a heal, Focus Energy, Follow Me, a reset of the lowered stats.
 */
export const zEffectOf = (kwArgs: { readonly zeffect?: unknown }): { zEffect?: true } =>
  kwArgs.zeffect ? { zEffect: true } : {}
