// The abilities the log shows of the foe's Pokémon after a live battle's first menu (#177). The
// foe's party holds no ability where the log showed none by then (live-party.ts), and the game's
// pop-up draws the ability its Pokémon holds. So before the first pop-up of such a Pokémon the live
// build gives it the ability the log shows, through the command that ends Trace's sequence
// (abilities.ts). The change sits in the block of the pop-up, so the blocks before it stay as the
// game played them. Pure: every number of the game comes in from build/gen5/bw2.json.
import type { BattleScript } from '../../script/events.ts'
import type { BattleNumbers } from '../bw2-numbers.ts'
import type { ServerCommand } from '../server-cmd.ts'
import type { Written } from './blocks.ts'
import { gen5Ability } from './names.ts'
import type { PartyMon } from './party-mon.ts'
import { revealedSets } from './revealed.ts'
import { clientOf, monIdOf, type PartyStart } from './slots.ts'

/** The ability each far Pokémon takes before its first pop-up, by mon ID: the one the log shows,
 * for each member of the `far` party, in `start`'s order, that holds none. */
export function shownAbilities(
  script: Pick<BattleScript, 'teams' | 'events'>,
  far: readonly PartyMon[],
  start: PartyStart,
  battle: Pick<BattleNumbers, 'single' | 'monIds'>,
): ReadonlyMap<number, number> {
  const { sets } = revealedSets(script)
  const client = clientOf(battle.single, 'far')
  const shown = new Map<number, number>()
  far.forEach((mon, slot) => {
    const ability = sets.far[start.order.far[slot] ?? -1]?.ability
    if (mon.ability === undefined && ability !== undefined) {
      shown.set(monIdOf(battle.monIds, client, slot), gen5Ability(ability))
    }
  })
  return shown
}

/** `commands` with the change of ability before the first pop-up of each Pokémon `left` holds,
 * which leaves `left` once it has its change. */
function withChanges(commands: readonly ServerCommand[], left: Map<number, number>) {
  return commands.flatMap((command) => {
    const [monId] = command.command === 'SC_ABILITY_POPUP_IN' ? command.args : []
    const ability = monId === undefined ? undefined : left.get(monId)
    if (monId === undefined || ability === undefined) return [command]
    left.delete(monId)
    return [{ command: 'SC_OP_CHANGE_ABILITY', args: [monId, ability] }, command]
  })
}

/** `actions` with each Pokémon of `abilities` given its ability before its first pop-up. */
export function withShownAbilities(
  actions: readonly (readonly Written[])[],
  abilities: ReadonlyMap<number, number>,
): Written[][] {
  const left = new Map(abilities)
  return actions.map((action) =>
    action.map((written) => {
      if (left.size === 0) return written
      return { ...written, commands: withChanges(written.commands, left) }
    }),
  )
}
