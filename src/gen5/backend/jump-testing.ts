// The two ways to a turn's start for the specs of the jump (#223): the whole replay's blocks before
// it, and the jump's catch-up, each through the model client.
import type { BattleScript } from '../../script/events.ts'
import type { ServerCommand } from '../server-cmd.ts'
import { blockTurns } from './block-turns.ts'
import { jumpTo } from './jump.ts'
import { ClientModel } from './jump-client-testing.ts'
import { buildGen5Replay, type Gen5Replay } from './replay.ts'
import { REPLAY_NUMBERS as NUMBERS } from './replay.fixtures.ts'

/** A replay with the turn of each of its blocks. */
export interface Turned {
  readonly replay: Gen5Replay
  readonly turns: readonly number[]
}

/** The replay of `script` on the invented numbers. */
export function turnedOf(script: BattleScript, id = 'gen5-spec'): Turned {
  const replay = buildGen5Replay(script, NUMBERS, id)
  return { replay, turns: blockTurns(script, replay.blocks) }
}

/** Every turn of the replay that a jump goes to. */
export const turnsIn = ({ turns }: Turned): number[] =>
  Array.from({ length: turns.at(-1) ?? 1 }, (_, i) => i + 1)

/** The commands of the catch-up to `turn`. */
export const caughtUp = ({ replay, turns }: Turned, turn: number): ServerCommand[] =>
  jumpTo(replay, { turns, turn }, NUMBERS).blocks.flatMap(({ commands }) => commands)

/** The client at the start of `turn` after `commands`, the jump's catch-up unless a spec gives
 * others. */
export const jumped = (one: Turned, turn: number, commands = caughtUp(one, turn)) =>
  new ClientModel(NUMBERS, one.replay).follow(commands)

/** The client at the start of `turn` after the whole replay's blocks before it. */
export function whole({ replay, turns }: Turned, turn: number): ClientModel {
  const before = replay.blocks.filter((_, i) => (turns[i] ?? 1) < turn)
  return new ClientModel(NUMBERS, replay).follow(before.flatMap(({ commands }) => commands))
}
