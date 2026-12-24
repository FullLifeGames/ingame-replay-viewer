// The player's Pokémon in Black 2's memory as live play writes their copied moves (#241). The first
// copy looks for the battle once: the server that waits for the actions, and from it the container
// that keeps each Pokémon of the clients by its mon ID until the battle ends. Every write follows a
// check that the Pokémon there has the mon ID it goes to.
import { clientCon, monById, waitingServer } from '../../gen5/battle-mons.ts'
import type { Bw2Numbers } from '../../gen5/bw2-numbers.ts'
import { type CopiedMoves, moveWrites } from '../../gen5/live-moves.ts'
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
    this.container ??= clientCon(read, waitingServer(this.mainRam(), numbers), battle)
    const con = this.container
    return copies.flatMap((copied) => {
      const address = monById(read, con, battle, copied.monId)
      if (address === undefined) {
        const what = `your ${copied.species}, whose copied moves its menu shows`
        throw new Error(`Black 2’s memory does not hold ${what}`)
      }
      return moveWrites(battle, address, copied)
    })
  }
}
