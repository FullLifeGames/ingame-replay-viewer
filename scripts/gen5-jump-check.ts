// The checks and the figures of one jump of scripts/gen5-jump.ts (#223): both parties' order and HP
// at the arrival, held to what the replay's blocks before the turn leave, and at each block played
// after it, by the same lines as a whole replay's run (gen5-moment-party.ts, gen5-moment-hp.ts);
// the frames and seconds to the arrival and the catch-up's slowest block. Pure.
import type { PartyOrders } from '../src/gen5/backend/moves.ts'
import type { WrittenSides } from '../src/gen5/backend/party-mon.ts'
import type { Gen5Block } from '../src/gen5/backend/replay.ts'
import type { MarkRecord } from '../src/gen5/hook.ts'
import { AT_TURN } from '../src/gen5/jump-run.ts'
import { hpLines } from './gen5-moment-hp.ts'
import { type PartyStart, partyLines } from './gen5-moment-party.ts'

/** The name under which the checks of a block stand for the arrival. */
const ARRIVAL = 'arrival'
/** No line of a log: the order at turn 1, before any block. */
const BEFORE = -1

/** A jump of the replay's blocks: it arrives before block `from`, and `play` blocks follow. */
export interface Arrival {
  blocks: readonly Gen5Block[]
  from: number
  play: number
}

/** What the run read and what the replay holds: the run's own marks, both parties as read at the
 * action menu, the writer's party orders and the parties as written. */
export interface Readings {
  marks: readonly Pick<MarkRecord, 'name' | 'values'>[]
  start: PartyStart
  orders: readonly PartyOrders[]
  written: WrittenSides
}

/** The blocks before the arrival as one block, whose commands all count for the HP and whose last
 * line names the party order; at turn 1 the order is the one the battle started with. */
function prefixOf({ blocks, from }: Arrival, { start, orders }: Readings) {
  const before = blocks.slice(0, from)
  const lines = before.at(-1)?.lines ?? [BEFORE]
  const block: Gen5Block = { name: ARRIVAL, lines, commands: before.flatMap((b) => b.commands) }
  if (from > 0) return { block, orders }
  const side = (of: 'near' | 'far') => start[of].mons.map((mon) => mon.monId)
  return { block, orders: [...orders, { line: BEFORE, near: side('near'), far: side('far') }] }
}

export function arrivalChecks(
  arrival: Arrival,
  readings: Readings,
): { lines: string[]; ok: boolean } {
  const { blocks, from, play } = arrival
  const { marks, start, written } = readings
  const prefix = prefixOf(arrival, readings)
  const checked = [prefix.block, ...blocks.slice(from, from + play)]
  const renamed = marks.map((mark) =>
    mark.name === AT_TURN ? { ...mark, name: `${ARRIVAL}-answered` } : mark,
  )
  const party = partyLines(checked, renamed, start, prefix.orders)
  const hp = hpLines(checked, renamed, start, written)
  const lines = [...party.lines.map((line) => `party ${line}`), ...hp.lines]
  return { lines, ok: party.matches && hp.off === 0 }
}

/** The frames from the kept state's `frame` to the arrival, its seconds from the run's first
 * frame and the catch-up's slowest block; undefined for a run that did not arrive. */
export function jumpFigures(
  marks: readonly Pick<MarkRecord, 'name' | 'frame' | 'wallMs'>[],
  frame: number,
) {
  const arrived = marks.find((mark) => mark.name === AT_TURN)
  if (!arrived) return undefined
  const answers = marks
    .slice(0, marks.indexOf(arrived))
    .filter((mark) => mark.name.endsWith('-answered'))
  const spent = answers.map((mark, i) => ({
    name: mark.name.replace(/-answered$/, ''),
    frames: mark.frame - (answers[i - 1]?.frame ?? frame),
  }))
  const slowest = spent.toSorted((a, b) => b.frames - a.frames)[0]
  return { frames: arrived.frame - frame, seconds: arrived.wallMs / 1000, slowest }
}
