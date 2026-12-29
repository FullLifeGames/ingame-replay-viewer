// What Showdown heals on the bench with no line in the log, by Regenerator and Natural Cure (#261).
// The player's request alone shows it, so the page writes a benched member's HP, maximum HP and
// status where they differ from what the stream leaves in the game, by two instructions that the
// game has. They stand ahead of the CHOOSE, and no list is open before it.
//
// Showdown also takes a forme of the battle back at the faint: a Mega Evolution, a Primal Reversion,
// an Ultra Burst, a Tera forme, a Blade Forme (#271). The request names the species that each member
// has from then on, and the party list shows it. So the page turns a fainted member back by a
// FORM_CHANGE that draws nothing, at the empty place it left. The request that asks for its
// replacement comes before anyone else stands there.
import type { Protocol } from '@pkmn/protocol'

import { Gen3Error } from './errors'
import type { BattleState, SlotState } from './jump/battle-state'
import { readState } from './jump/state'
import type { Instruction, Status, Stream } from './stream/instructions'
import { speciesOf } from './tables/lookup'

/** The request's HP, maximum HP and status. Showdown writes `fnt` in place of a fainted one's
 * status. */
export function healthOf({ hp, maxhp, condition }: Protocol.Request.Pokemon) {
  const [, status = 'none'] = condition.split(' ')
  return { hp, maxHp: maxhp, status }
}

type Member = Protocol.Request.Pokemon

/** The species that the request names for a fainted member, where the game holds a forme of the
 * battle for it. A cosmetic forme is no such one: it is the species of the slot's record. */
function speciesBack({ species, base, lasting }: SlotState, mon: Member): number | undefined {
  if (species === base && lasting === undefined) return undefined
  const wanted = speciesOf(mon.speciesForme).number
  return wanted === species ? undefined : wanted
}

const NEAR = ['near', 'nearRight'] as const

/** The FORM_CHANGE of a fainted member, at the place it left empty. */
function formeBack(state: BattleState, slot: number, held: SlotState, mon: Member): Instruction[] {
  const side = NEAR.find((at) => {
    const place = state.places[at]
    return place?.slot === slot && place.left === 'faint'
  })
  const species = side && speciesBack(held, mon)
  if (side === undefined || species === undefined) return []
  const lasting = held.lasting !== undefined
  return [{ op: 'formChange', side, species, look: 'none', lasting }]
}

/** Gives each member that `state` holds fainted the species of the request, for a late start: its
 * catch-up would bring back a lasting forme that the faint has ended, and no place is left empty. */
export function takeFormesBack(
  { parties }: BattleState,
  request: Protocol.Request,
  order: readonly number[],
): void {
  request.side?.pokemon.forEach((mon, row) => {
    const held = parties.near[order[row] ?? row]
    const species = held?.hp === 0 ? speciesBack(held, mon) : undefined
    if (!held || species === undefined) return
    held.species = species
    if (held.lasting === undefined) return
    if (species === held.base) delete held.lasting
    else held.lasting = { species, look: 'none' }
  })
}

/** The MAX_HPs and STATUSes of the benched members that the request shows with other values than
 * the instructions `played` leave, with `order` the party slot at each row of the request's list.
 * A benched member's next SWITCH_IN writes its own HP from the log. With them the FORM_CHANGEs of the
 * fainted ones. */
export function benchRecords(
  tables: Pick<Stream, 'parties'>,
  played: readonly Instruction[],
  request: Protocol.Request,
  order: readonly number[],
): Instruction[] {
  const state = readState({ ...tables, instructions: played }, played.length)
  return (request.side?.pokemon ?? []).flatMap((mon, row): Instruction[] => {
    if (mon.active === true && mon.fainted !== true) return []
    const slot = order[row] ?? row
    const held = state.parties.near[slot]
    if (!held) throw new Gen3Error(`the game holds no Pokémon in slot ${String(slot)}`)
    if (mon.fainted === true) return formeBack(state, slot, held, mon)
    const { hp, maxHp, status } = healthOf(mon)
    const records: Instruction[] = []
    if (held.hp !== hp || held.maxHp !== maxHp) {
      records.push({ op: 'maxHp', side: 'near', slot, maxHp, hp })
    }
    if (held.status !== status) {
      records.push({ op: 'status', side: 'near', slot, status: status as Status })
    }
    return records
  })
}
