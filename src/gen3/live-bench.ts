// What Showdown heals on the bench with no line in the log, by Regenerator and Natural Cure (#261).
// The player's request alone shows it, so the page writes a benched member's HP, maximum HP and
// status where they differ from what the stream leaves in the game, by two instructions that the
// game has. They stand ahead of the CHOOSE, and no list is open before it.
import type { Protocol } from '@pkmn/protocol'

import { Gen3Error } from './errors'
import { readState } from './jump/state'
import type { Instruction, Status, Stream } from './stream/instructions'

/** The request's HP, maximum HP and status. Showdown writes `fnt` in place of a fainted one's
 * status. */
export function healthOf({ hp, maxhp, condition }: Protocol.Request.Pokemon) {
  const [, status = 'none'] = condition.split(' ')
  return { hp, maxHp: maxhp, status }
}

/** The MAX_HPs and STATUSes of the benched members that the request shows with other values than
 * the instructions `played` leave, with `order` the party slot at each row of the request's list.
 * A benched member's next SWITCH_IN writes its own HP from the log. */
export function benchRecords(
  tables: Pick<Stream, 'parties'>,
  played: readonly Instruction[],
  request: Protocol.Request,
  order: readonly number[],
): Instruction[] {
  const { near } = readState({ ...tables, instructions: played }, played.length).parties
  return (request.side?.pokemon ?? []).flatMap((mon, row): Instruction[] => {
    if (mon.active === true || mon.fainted === true) return []
    const slot = order[row] ?? row
    const held = near[slot]
    if (!held) throw new Gen3Error(`the game holds no Pokémon in slot ${String(slot)}`)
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
