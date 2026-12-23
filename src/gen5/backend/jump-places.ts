// Who stands where in the client as the jump's catch-up follows the server commands (#223): each
// client's party in its order and the battle position of each Pokémon in place, as pokebw2's
// MonIDToBattlePos (src/battle/btl_main.c) finds it. Pure: the numbers come in from
// build/gen5/bw2.json.
import { battlePos } from '../battle-mons.ts'
import type { BattleSetup } from '../bw2-numbers.ts'
import type { ServerCommand } from '../server-cmd.ts'
import type { Gen5Replay, ReplayNumbers } from './replay.ts'
import { clientOf, frontCount, monIdOf, PARK_SIDES, setupOf } from './slots.ts'

/** The replay's parts that say who starts where. */
export type StartedReplay = Pick<Gen5Replay, 'style' | 'parties'>

export interface Places {
  /** Follows one command: a send-in and a swap of places change a party's order. */
  follow(command: ServerCommand): void
  /** The mon ID at a client's place in its party. */
  at(client: number | undefined, index: number | undefined): number | undefined
  /** The battle position of a client's place, and of a Pokémon in place. */
  posAt(client: number, index: number): number
  posOf(monId: number | undefined): number | undefined
  /** The mon ID of the Pokémon at each position, in the order of the clients' places. */
  standing(): readonly (readonly [pos: number, monId: number])[]
}

/** The places at the start of `replay`. */
export function placesOf(numbers: Pick<ReplayNumbers, 'battle'>, replay: StartedReplay): Places {
  const setup: BattleSetup = setupOf(numbers.battle, replay.style === 'double')
  const front = frontCount(setup)
  const orders = new Map(
    (['near', 'far'] as const).map((side) => {
      const client = clientOf(setup, side)
      const party = replay.parties[PARK_SIDES[side]]
      return [client, party.map((_, slot) => monIdOf(numbers.battle.monIds, client, slot))]
    }),
  )
  const posAt = (client: number, index: number) => battlePos(setup, client, index)
  const indexOf = (client: number, pos: number | undefined) =>
    Array.from({ length: front }, (_, index) => posAt(client, index)).indexOf(pos ?? NaN)
  const swap = (client: number, first: number, second: number) => {
    const order = orders.get(client)
    const [a, b] = [order?.[first], order?.[second]]
    if (order === undefined || a === undefined || b === undefined) {
      throw new Error('a command names a place that the party has not')
    }
    order[first] = b
    order[second] = a
  }
  const standing = () =>
    [...orders].flatMap(([client, order]) =>
      order.slice(0, front).map((monId, index) => [posAt(client, index), monId] as const),
    )
  return {
    follow({ command, args: [client = NaN, first = NaN, second = NaN] }) {
      if (command === 'SC_OP_SEND_IN') swap(client, first, second)
      if (command === 'SC_SWAP_POS') swap(client, indexOf(client, first), indexOf(client, second))
    },
    at: (client = NaN, index = NaN) => orders.get(client)?.[index],
    posAt,
    posOf: (monId) => standing().find(([, one]) => one === monId)?.[0],
    standing,
  }
}
