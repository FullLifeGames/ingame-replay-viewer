// The turn of each block of a Gen 5 replay, for the panel beside the game (#220) and the jump to
// a turn (#223): a block belongs to the last turn that the log began before the block's first
// line, and the blocks before the first turn belong to turn 1. Pure and free of the game's
// numbers.
import type { BattleScript } from '../../script/events.ts'
import type { Gen5Block } from './replay.ts'

/** The turn of each of `blocks`, the blocks of the replay of `script`, in their order. */
export function blockTurns(
  script: Pick<BattleScript, 'events'>,
  blocks: readonly Pick<Gen5Block, 'lines'>[],
): readonly number[] {
  const turns = script.events.filter((event) => event.kind === 'turn')
  return blocks.map(({ lines: [first = 0] }) => {
    return turns.findLast((turn) => turn.line < first)?.number ?? 1
  })
}

/** The battle's last turn, 0 for one that ends before its first (#223). */
export function lastTurnOf(script: Pick<BattleScript, 'events'>): number {
  return script.events.filter((event) => event.kind === 'turn').at(-1)?.number ?? 0
}
