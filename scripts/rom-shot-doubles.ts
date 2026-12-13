// The scenes of a double (#160): its four leads, and the first spread move's bars.
import { POSITION } from '../src/gen3/stream/format.ts'
import type { BattlerPosition } from '../src/gen3/stream/format.ts'
import type { Instruction, Stream } from '../src/gen3/stream/instructions.ts'

import { barCheck, hpBarAt } from './rom-shot-places.ts'
import type { HpChange } from './rom-shot-places.ts'
import type { Check } from './rom-shot-probes.ts'
import type { Scene } from './rom-shot-scenes.ts'

const POSITIONS = Object.keys(POSITION) as BattlerPosition[]

// The colour of the first pixel row of an HP bar that is more than half full, measured on the frame
// of 2715845058 that rom-shot-places.ts was measured on.
const FULL_BAR = 0x5ad684

/**
 * The four healthboxes after the leads' last SEND_OUT, each with a full bar. A double's healthbox
 * has one place for its HP, which shows the bar or the number, so a full bar hides the number too.
 */
export function leadsCheck(stream: Stream, shot: string): Check {
  const checks = POSITIONS.map((position): Check => {
    const { x, y, width } = hpBarAt(stream, position)
    return { probe: 'blank', shot, region: { x, y, width, height: 1 }, colour: FULL_BAR }
  })
  return { probe: 'all', checks }
}

interface Group {
  first: number
  last: number
}

const groupsOf = (instructions: readonly Instruction[]): Group[] =>
  instructions.flatMap((instruction, at) =>
    instruction.op === 'together' ? [{ first: at + 1, last: at + instruction.count }] : [],
  )

const isIn = ({ first, last }: Group, { at }: HpChange) => at >= first && at <= last

/**
 * The HP changes that play one at a time. The progress count jumps over a TOGETHER's ops, so the
 * shot tool finds no frame between two of them.
 */
export function singleChanges(
  instructions: readonly Instruction[],
  changes: readonly HpChange[],
): HpChange[] {
  const groups = groupsOf(instructions)
  return changes.filter((change) => !groups.some((group) => isIn(group, change)))
}

/** The bars of the first spread move that hit two Pokémon or more, on the frame after they moved. */
export function spreadScene(stream: Stream, changes: readonly HpChange[]): Scene | undefined {
  const spreads = groupsOf(stream.instructions).map((group) => ({
    done: group.last + 1,
    hits: changes.filter((change) => isIn(group, change)),
  }))
  const spread = spreads.find(({ hits }) => hits.length > 0)
  if (spread === undefined) return undefined
  const name = 'first-spread'
  return {
    name,
    shots: [{ name, done: spread.done, frames: 0 }],
    check: { probe: 'all', checks: spread.hits.map((hit) => barCheck(stream, name, hit)) },
  }
}

// The positions with a mon out at END, which the outro sends back into their balls.
function outAtEnd(instructions: readonly Instruction[]): number {
  const out = new Set<BattlerPosition>()
  for (const instruction of instructions) {
    const { op } = instruction
    if (op === 'sendOut' || op === 'switchIn') out.add(instruction.side)
    if (op === 'withdraw' || op === 'faint') out.delete(instruction.side)
  }
  return out.size
}

// A double's outro sends up to four mons back, one after the other, about 33 frames each. The
// trainer of a winner then slides in for 48 frames, and the scene holds for 120. Measured on mGBA's
// frames, the trainer stood still from frame 120 at the latest with two mons out (2630713962), 170
// with two and a Substitute (2715845058) and 180 with four (a hand-written double). The shot lies 90
// frames into the hold, which leaves a Substitute its 50 frames. With no winner (a tie, an unknown
// end) Outro_SlideWinnerIn returns at once (rom/gen3/src/replay_outro.c) and the slide's frames
// drop out.
const RETURN_FRAMES = 33
const SLIDE_FRAMES = 48
const INTO_HOLD = 90

/** The frames from END into a double's outro at which the trainer stands at its place. */
export function outroFrames({ instructions }: Stream): number {
  const end = instructions.at(-1)
  const winner = end?.op === 'end' && (end.outcome === 'nearWon' || end.outcome === 'farWon')
  const slide = winner ? SLIDE_FRAMES : 0
  return outAtEnd(instructions) * RETURN_FRAMES + slide + INTO_HOLD
}
