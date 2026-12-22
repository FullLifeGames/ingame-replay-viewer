// The party order that Black 2's battle keeps for each side while a Gen 5 replay plays (#108,
// lane plan D1). The order starts as `partyOrder` gives it, or as a live battle's start (#177). A
// side holds `fronts` Pokémon in place, one in a single and two in a double (#167): the Pokémon
// at a position index n stands in party slot n. Each send-in swaps the slot of its position with
// the incoming Pokémon's, as ServerControl_SwitchInCore does on the server and
// BattleClient_ScOpSendIn on the client, both through BattleParty_Swap in pokebw2's
// src/battle/btl_main.c. A fainted Pokémon keeps its place until the next send-in there. When
// Illusion's disguise ends, the game keeps the disguise's Pokémon in place, and the real one is
// its alias until it leaves (lane plan D8). A faint is the Pokémon's the log names, which after a
// disguise's end is the real one, so the Pokémon it posed as can still come in. Where the log
// never ends the disguise, `disguisedFaint` tells whose faint it was (#159). The game raises the
// Pokémon that comes in by its HP alone (sendInCommands), as IsFainted reads an HP of 0. Where a
// disguised Pokémon leaves alive for the one it posed as, the game recalls that one and sends it
// in again, from its position's slot to the same slot. A send-in that the game's party cannot
// follow fails by its log line and species.
import { sendInSwap } from '../../live/party.ts'
import type { BattleScript } from '../../script/events.ts'
import { logLine } from '../../script/lines.ts'
import { placeOf } from '../../script/places.ts'
import type { PlacedRef, PokemonRef, Side } from '../../script/types.ts'
import { gen5, generation } from './names.ts'
import type { EventOf } from './rules.ts'
import { ILLUSION } from './ruled-set.ts'
import { partyOrder, type PartyStart, refKey } from './slots.ts'

/** What a send-in did to the party: the incoming Pokémon's slot before the swap, the position
 * index it comes into, and the Pokémon it sent back; none after a faint. The slot is its
 * position's for a Pokémon whose disguised double stood there. */
interface SentIn {
  readonly slot: number
  readonly index: number
  readonly out?: PokemonRef
}

export interface PartyState {
  /** The side's team indices in the game's party order. */
  order(side: Side): readonly number[]
  /** The position index of the Pokémon the game holds for `ref` when it stands in place, fainted
   * or not; else undefined. */
  placed(ref: PokemonRef): number | undefined
  /** Swaps the incoming Pokémon to the front; throws by name where the game cannot follow. */
  sendIn(event: EventOf<'switchIn'>): SentIn
  /** Marks `ref` fainted, which the log names. The Pokémon in place stays there until the next
   * send-in, and `ref` comes back only where the faint was a disguise's. */
  faint(ref: PlacedRef): void
  /** Follows the end of a disguise: the real Pokémon becomes the alias of the one in place until
   * it leaves; throws by name when the disguise does not stand in place. */
  alias(event: EventOf<'replace'>): void
  /** Follows Ally Switch: the side's two Pokémon in place change places, with the disguises'
   * aliases of their places. */
  swap(event: EventOf<'swap'>): void
  /** The Pokémon that a move at `ref` aims at: the one in place where that fainted. The log names
   * the real Pokémon there when a disguised one fainted with no end of its disguise. */
  targetOf(ref: PlacedRef): PokemonRef
  /** The Pokémon the game holds for `ref`: the one in place for its alias, else `ref`. */
  gameRef(ref: PokemonRef): PokemonRef
}

/** The species of a battle script's Pokémon, by which an error names it. */
export function speciesOf(script: Pick<BattleScript, 'teams'>, ref: PokemonRef): string {
  return script.teams[ref.side][ref.index]?.species ?? `Pokémon ${String(ref.index)}`
}

/** What the refusals read: the script's teams and events, each side's order, the count of Pokémon a side
 * holds in place, the Pokémon that fainted, the places (`placeKey`) whose Pokémon in place did,
 * and each place's alias by the real Pokémon's team index. */
interface Party {
  readonly script: Pick<BattleScript, 'teams' | 'events' | 'gen'>
  readonly orders: Readonly<Record<Side, readonly number[]>>
  readonly fronts: number
  readonly fainted: ReadonlySet<string>
  readonly down: ReadonlySet<string>
  readonly aliases: ReadonlyMap<string, number>
}

/** The key of a side's place by its position index. */
const placeKey = (side: Side, index: number): string => `${side} at ${String(index)}`

/** The Pokémon in place at `side`'s position index `index`, fainted or not. */
const frontAt = (party: Party, side: Side, index: number): PokemonRef => ({
  side,
  index: party.orders[side][index] ?? -1,
})

/** The Pokémon the game holds for `ref`: the one in place for its place's alias, else `ref`. */
function gameRefOf(party: Party, ref: PokemonRef): PokemonRef {
  const places = Array.from({ length: party.fronts }, (_, index) => index)
  const at = places.find((index) => party.aliases.get(placeKey(ref.side, index)) === ref.index)
  return at === undefined ? ref : frontAt(party, ref.side, at)
}

/** The position index of the Pokémon the game holds for `ref` when it stands in place. */
function placedOf(party: Party, ref: PokemonRef): number | undefined {
  const slot = party.orders[ref.side].indexOf(gameRefOf(party, ref).index)
  return slot !== -1 && slot < party.fronts ? slot : undefined
}

/** The position index the log gives `ref` where the game does not hold it in place. */
const placeOfLog = (party: Party, ref: PlacedRef): number => placedOf(party, ref) ?? placeOf(ref)

/** Whether @pkmn's Gen 5 data gives `species` Illusion. */
export const canPose = (species: string): boolean =>
  Object.values(gen5.species.get(species)?.abilities ?? {}).includes(ILLUSION)

/**
 * The Pokémon that fainted as `who`, which the log sends in again: the one Pokémon of its side that
 * has not fainted and can have Illusion. A faint without a hit, such as by Stealth Rock, ends no
 * disguise in the log. Undefined where none or more than one can have posed as `who`.
 */
function disguisedFaint({ script, fainted }: Party, who: PokemonRef): PokemonRef | undefined {
  const posers = script.teams[who.side].flatMap(({ species }, index) => {
    const one = { side: who.side, index }
    return canPose(species) && !fainted.has(refKey(one)) ? [one] : []
  })
  return posers.length === 1 ? posers[0] : undefined
}

/** The team size the log's last `|teamsize|` gives `side`, or undefined. */
function teamSizeOf({ script }: Party, side: Side): number | undefined {
  const sizes = script.events.flatMap((event) =>
    event.kind === 'teamSize' && event.side === side ? [event.size] : [],
  )
  return sizes.at(-1)
}

/** Why the game cannot send in `who`, which fainted with no poser among the members the log
 * shows. Where the side's team holds more than those in a generation with Illusion, a Zoroark the
 * log never shows may have fainted as `who` (#195, lane plan D8), and the words say so. */
function faintedRefusal(party: Party, who: PokemonRef): string {
  const { script } = party
  const name = speciesOf(script, who)
  const refusal = `the log sends in ${name}, which fainted`
  const shown = script.teams[who.side].length
  const size = teamSizeOf(party, who.side) ?? shown
  const illusion = generation(script.gen).abilities.get(ILLUSION)?.exists === true
  if (size <= shown || !illusion || canPose(name)) return refusal
  const of = `the log shows ${String(shown)} of the team’s ${String(size)} Pokémon`
  return `${refusal}; ${of}, so a Zoroark it never shows may have fainted as ${name}`
}

/** Why the game cannot send in `who` at position index `index`: no such Pokémon, one in place
 * at the other position of a double, as where a disguise of it stood beside it, or fainted. */
function inRefusal(party: Party, who: PokemonRef, index: number): string | undefined {
  const { side } = who
  const slot = party.orders[side].indexOf(who.index)
  if (slot === -1) return `the ${side} side’s party holds no Pokémon ${String(who.index)}`
  if (slot < party.fronts && slot !== index) {
    return `the log sends in ${speciesOf(party.script, who)}, which the game holds in place beside it`
  }
  const stays = party.fainted.has(refKey(who)) && disguisedFaint(party, who) === undefined
  return stays ? faintedRefusal(party, who) : undefined
}

/** Why the game cannot send back `replaces` from position index `index`: the log's Pokémon sent
 * back is not the game's one in place there, or the log sends back none while that one has not
 * fainted, or one after a faint. */
function backRefusal(party: Party, event: EventOf<'switchIn'>, index: number): string | undefined {
  const { side } = event.who
  const held = frontAt(party, side, index)
  const back = party.down.has(placeKey(side, index)) ? undefined : held
  const { replaces } = event
  const sentBack = replaces && gameRefOf(party, replaces)
  if (sentBack?.index === back?.index) return undefined
  const sent = replaces === undefined ? 'no Pokémon' : speciesOf(party.script, replaces)
  const name = speciesOf(party.script, held)
  const holds = back === undefined ? `${name}, which fainted` : `${name} in place`
  return `the log sends back ${sent}; the game holds ${holds}`
}

/** Ally Switch: the side's first two entries change places, and with them the disguises' aliases
 * of their places. The faint marks stay: BattleHandler_SwapPoke leaves a fainted Pokémon where it
 * stands, so both of the two must be alive and neither place is marked. Throws by log line and
 * species where one of them has fainted, as Showdown fails the move then. */
function swapPlaces(
  party: Party,
  orders: Record<Side, readonly number[]>,
  aliases: Map<string, number>,
  { who: { side }, line }: EventOf<'swap'>,
): void {
  const gone = [0, 1].find((index) => party.down.has(placeKey(side, index)))
  if (gone !== undefined) {
    const name = speciesOf(party.script, frontAt(party, side, gone))
    throw new Error(`${logLine(line)}: the log swaps ${name}, which fainted`)
  }
  orders[side] = sendInSwap(orders[side], 0, 1)
  const [left, right] = [placeKey(side, 0), placeKey(side, 1)]
  const [leftAlias, rightAlias] = [aliases.get(left), aliases.get(right)]
  for (const [key, alias] of [
    [left, rightAlias],
    [right, leftAlias],
  ] as const) {
    if (alias === undefined) aliases.delete(key)
    else aliases.set(key, alias)
  }
}

/** The party state of `script`'s sides at the battle's start, each holding `fronts` Pokémon in
 * place. */
export function partyState(
  script: Pick<BattleScript, 'teams' | 'events' | 'preview' | 'gen'>,
  start: PartyStart['order'] = partyOrder(script),
  fronts = 1,
): PartyState {
  const orders: Record<Side, readonly number[]> = { near: start.near, far: start.far }
  const fainted = new Set<string>()
  const down = new Set<string>()
  const aliases = new Map<string, number>()
  const party: Party = { script, orders, fronts, fainted, down, aliases }
  return {
    order: (side) => orders[side],
    placed: (ref) => placedOf(party, ref),
    sendIn(event) {
      const index = placeOf(event.who)
      const why = inRefusal(party, event.who, index) ?? backRefusal(party, event, index)
      if (why !== undefined) throw new Error(`${logLine(event.line)}: ${why}`)
      const { side } = event.who
      const poser = fainted.has(refKey(event.who)) ? disguisedFaint(party, event.who) : undefined
      if (poser !== undefined) {
        fainted.delete(refKey(event.who))
        fainted.add(refKey(poser))
      }
      const out = frontAt(party, side, index)
      const slot = orders[side].indexOf(event.who.index)
      orders[side] = sendInSwap(orders[side], index, slot)
      aliases.delete(placeKey(side, index))
      return down.delete(placeKey(side, index)) ? { slot, index } : { slot, index, out }
    },
    faint(ref) {
      fainted.add(refKey(ref))
      down.add(placeKey(ref.side, placeOfLog(party, ref)))
    },
    alias(event) {
      const { side } = event.who
      const index = placeOf(event.who)
      const held = frontAt(party, side, index)
      if (gameRefOf(party, event.replaces).index !== held.index) {
        const ends = speciesOf(script, event.replaces)
        const why = `the log ends the disguise of ${ends}; the game holds ${speciesOf(script, held)}`
        throw new Error(`${logLine(event.line)}: ${why} in place`)
      }
      aliases.set(placeKey(side, index), event.who.index)
    },
    swap(event) {
      swapPlaces(party, orders, aliases, event)
    },
    targetOf(ref) {
      const key = placeKey(ref.side, placeOfLog(party, ref))
      return down.has(key) && aliases.get(key) !== ref.index
        ? frontAt(party, ref.side, placeOfLog(party, ref))
        : ref
    },
    gameRef: (ref) => gameRefOf(party, ref),
  }
}
