// The Pokémon in Black 2's memory that live play writes: the copied moves of the player's (#241),
// and the foe's of a Random Battle, each over its placeholder (#269). The first write looks for the
// battle once: the server that waits for the actions, and from it the container that keeps each
// Pokémon of the clients by its mon ID until the battle ends. Every write follows a check that the
// Pokémon there has the mon ID it goes to, and a foe's that it is a placeholder.
import { PLACEHOLDER } from '../../gen5/backend/live-party.ts'
import { gen5Specie } from '../../gen5/backend/names.ts'
import { clientOf, monIdOf } from '../../gen5/backend/slots.ts'
import { clientCon, monById, offsetOf, waitingServer } from '../../gen5/battle-mons.ts'
import type { Bw2Numbers } from '../../gen5/bw2-numbers.ts'
import { type FoeJoin, joinWrites } from '../../gen5/foe-join.ts'
import { type CopiedMoves, moveWrites } from '../../gen5/live-moves.ts'
import { inMainRam } from '../../gen5/main-ram.ts'
import type { ReadRam } from '../../gen5/ram-check.ts'
import type { MemoryWrite } from '../../gen5/ram-write.ts'

export class LiveMons {
  private container: number | undefined
  private readonly read: ReadRam
  private readonly mainRam: () => Uint8Array

  /** `mainRam` gives a copy of all of main RAM. */
  constructor(read: ReadRam, mainRam: () => Uint8Array) {
    this.read = read
    this.mainRam = mainRam
  }

  /** The writes that give the Pokémon of `copies` their moves. Throws by name where the battle or
   * one of them is not where Black 2 keeps it. */
  writes(numbers: Bw2Numbers, copies: readonly CopiedMoves[]): MemoryWrite[] {
    if (copies.length === 0) return []
    const { battle } = numbers
    const { read } = this
    const con = this.containerIn(numbers)
    return copies.flatMap((copied) => {
      const address = monById(read, con, battle, copied.monId)
      if (address === undefined) {
        const what = `your ${copied.species}, whose copied moves its menu shows`
        throw new Error(`Black 2’s memory does not hold ${what}`)
      }
      return moveWrites(battle, address, copied)
    })
  }

  /** The writes that put the foes of `joins` over their placeholders. Throws by name on one whose
   * place holds none. */
  joins(numbers: Bw2Numbers, joins: readonly FoeJoin[]): MemoryWrite[] {
    if (joins.length === 0) return []
    const con = this.containerIn(numbers)
    return joins.flatMap((join) => {
      const place = this.placeholder(numbers, con, join.slot)
      if (place === undefined) {
        throw new Error(`Black 2’s memory holds no place for your foe’s ${join.species}`)
      }
      return joinWrites(numbers, place, join)
    })
  }

  /** The placeholder of the foe's start slot `slot` and the party's Pokémon that it points to;
   * undefined where another Pokémon or none stands there. */
  private placeholder({ battle }: Bw2Numbers, con: number, slot: number) {
    const { read } = this
    // The random format of Black 2 is a single.
    const monId = monIdOf(battle.monIds, clientOf(battle.single, 'far'), slot)
    const address = monById(read, con, battle, monId)
    if (address === undefined) return undefined
    const species = read(address + offsetOf(battle.monCore, 'species', 'BattleMonCore'), 2)
    const src = read(address + offsetOf(battle.mon, 'core.src', 'BattleMon'), 4)
    const isPlaceholder = species === gen5Specie(PLACEHOLDER.species).num && inMainRam(src)
    return isPlaceholder ? { address, src } : undefined
  }

  /** The clients' container, found once. */
  private containerIn(numbers: Bw2Numbers): number {
    const { read } = this
    this.container ??= clientCon(read, waitingServer(this.mainRam(), numbers), numbers.battle)
    return this.container
  }
}
