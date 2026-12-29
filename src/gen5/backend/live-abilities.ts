// The ability a live battle's pop-up draws (#177, #272). The game's pop-up draws the ability its
// Pokémon holds: none where the log showed none by the first menu (live-party.ts), the party's
// again after the Pokémon left and came back, and a copy's as its target held it. So the live build
// follows what the client holds, command by command, and before a pop-up whose line of the log
// names another ability it gives the Pokémon that one, through the command that ends Trace's
// sequence (abilities.ts). Where the line names none, as Trick's into Sticky Hold, the pop-up's
// command names it (absorb.ts). The change reads the line of its pop-up and the commands before
// it, so the blocks the game played stay as they were. Pure: every number of the game comes in
// from build/gen5/bw2.json.
import type { ScriptEvent } from '../../script/events.ts'
import type { Effect } from '../../script/types.ts'
import type { BattleNumbers } from '../bw2-numbers.ts'
import type { ServerCommand } from '../server-cmd.ts'
import type { Written } from './blocks.ts'
import { gen5Ability } from './names.ts'
import type { PartyMon } from './party-mon.ts'
import { clientOf, monIdOf } from './slots.ts'

/** The ability each Pokémon of both `parties` is written with, by mon ID; none for one that holds
 * none. */
export function heldAbilities(
  parties: Readonly<Record<'near' | 'far', readonly PartyMon[]>>,
  battle: Pick<BattleNumbers, 'single' | 'monIds'>,
): ReadonlyMap<number, number> {
  return new Map(
    (['near', 'far'] as const).flatMap((side) => {
      const client = clientOf(battle.single, side)
      return parties[side].flatMap(({ ability }, slot): [number, number][] =>
        ability === undefined ? [] : [[monIdOf(battle.monIds, client, slot), gen5Ability(ability)]],
      )
    }),
  )
}

const abilityOf = (effect: Effect | undefined) =>
  effect?.kind === 'ability' ? effect.name : undefined

/** The ability that an event names for its pop-up, where the pop-up's command names none: the
 * effect behind it where that is an ability (Trace's line gives Trace), else the ability an
 * ability's line shows, else the effect or reason of the line. */
function namedBy(event: ScriptEvent): string | undefined {
  const cause = abilityOf('cause' in event ? event.cause : undefined)
  if (cause !== undefined) return cause
  if (event.kind === 'ability') return event.ability
  return (
    abilityOf('effect' in event ? event.effect : undefined) ??
    abilityOf('reason' in event ? event.reason : undefined)
  )
}

/** The ability each line of the log names, as the game numbers it. */
function namedLines(events: readonly ScriptEvent[]): ReadonlyMap<number, number> {
  const lines = new Map<number, number>()
  for (const event of events) {
    const name = namedBy(event)
    if (name !== undefined && !lines.has(event.line)) lines.set(event.line, gen5Ability(name))
  }
  return lines
}

/** What the client holds of each Pokémon's ability, followed through the commands. */
class Abilities {
  private readonly now: Map<number, number | undefined>
  private readonly party: ReadonlyMap<number, number>

  constructor(party: ReadonlyMap<number, number>) {
    this.party = party
    this.now = new Map(party)
  }

  /** `command` as the game takes it, with the change to `named` before a pop-up of a Pokémon that
   * holds another. */
  follow(command: ServerCommand, named: number | undefined): ServerCommand[] {
    const [monId = NaN, value] = command.args
    switch (command.command) {
      case 'SC_ABILITY_POPUP_IN': {
        return this.popup(command, command.ability ?? named)
      }
      case 'SC_OP_CHANGE_ABILITY':
      case 'SC_CHANGE_ABILITY': {
        this.now.set(monId, value)
        break
      }
      case 'SC_TRANSFORM': {
        this.now.set(monId, this.now.get(value ?? NaN))
        break
      }
      // A Pokémon that leaves reads its party's again as it comes back.
      case 'SC_OP_CLEAR_FOR_SWITCH':
      case 'SC_FAINT': {
        this.now.set(monId, this.party.get(monId))
        break
      }
    }
    return [command]
  }

  private popup(command: ServerCommand, named: number | undefined): ServerCommand[] {
    const [monId = NaN] = command.args
    if (named === undefined || this.now.get(monId) === named) return [command]
    this.now.set(monId, named)
    return [{ command: 'SC_OP_CHANGE_ABILITY', args: [monId, named] }, command]
  }
}

/** `actions` with each Pokémon given the ability that the line of its pop-up names, where it holds
 * another then; `events` are the log's, and `held` the abilities the parties are written with. */
export function withNamedAbilities(
  actions: readonly (readonly Written[])[],
  events: readonly ScriptEvent[],
  held: ReadonlyMap<number, number>,
): Written[][] {
  const lines = namedLines(events)
  const abilities = new Abilities(held)
  return actions.map((action) =>
    action.map((written) => {
      const named = lines.get(written.line)
      const commands = written.commands.flatMap((command) => abilities.follow(command, named))
      return { ...written, commands }
    }),
  )
}
