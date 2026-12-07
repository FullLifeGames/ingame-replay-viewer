// The direct battle start (#97) as one plan from power-on to the battle's action menu: the
// takeover's steps to the park (direct-takeover.ts), then the park's writes, the go and the
// battle's entry (direct-park.ts). The script hands in the park's values before the run, and their
// pointer chains resolve in the page, so no wall time sits between the park and the go: the page
// writes the park in the frame the routine reads parked, and two runs keep the same frames. Pure:
// the numbers come in from build/gen5/bw2.json and build/gen5/routine.json.
import type { GaugeNumbers } from './bw2-gauge-numbers.ts'
import type { EntryNumbers } from './bw2-numbers.ts'
import type { StageNumbers } from './bw2-stage-numbers.ts'
import { park, type ParkSides } from './direct-park.ts'
import { takeover } from './direct-takeover.ts'
import { discSteps, DRAWN_LINE } from './disc.ts'
import { afterBattleStart, numbersSteps, SHOWN_LINE } from './hp-numbers.ts'
import type { MacroStep } from './macro.ts'
import type { RamCheck, RamRef } from './ram-check.ts'
import type { RoutineBuild } from './routine-order.ts'

/** The plan's steps, the log lines of any name it cut, the values it logs, and the log lines of
 * what the near box shows of its HP (hp-numbers.ts) and of the disc in a film set (disc.ts). */
export interface DirectEntry {
  steps: MacroStep[]
  notes: string[]
  watch: RamRef[]
  hpNumbers: string
  disc: string
}

/** What the park writes, the gauge's numbers when the near box's HP numbers are to hide, and the
 * stage's numbers when the disc of a film set is to hide. */
export interface EntrySides extends ParkSides {
  hpNumbers?: GaugeNumbers
  disc?: StageNumbers
}

type Hides = Pick<DirectEntry, 'steps' | 'hpNumbers' | 'disc'>

/** The steps of the hides asked for, the HP numbers' then the disc's, with both lines. */
function hidesOf(sides: EntrySides, mash: Parameters<typeof numbersSteps>[2]): Hides {
  const { hpNumbers: gauge, disc: stage, style } = sides
  const numbers = gauge ? numbersSteps(gauge, style, mash) : { steps: [], line: SHOWN_LINE }
  const disc = stage ? discSteps(stage, sides, mash) : { steps: [], line: DRAWN_LINE }
  return { steps: [...numbers.steps, ...disc.steps], hpNumbers: numbers.line, disc: disc.line }
}

/** The plan with the hides asked for right after the mark battle-start; none asked, the plan as
 * it is. */
function withHides(plan: MacroStep[], sides: EntrySides): Hides {
  if (sides.hpNumbers === undefined && sides.disc === undefined) {
    return { steps: plan, hpNumbers: SHOWN_LINE, disc: DRAWN_LINE }
  }
  return afterBattleStart(plan, (mash) => hidesOf(sides, mash))
}

/** The one plan from power-on: the takeover and the park, then the park's writes, the go and
 * the battle's entry, with the hide of the near HP numbers right after the mark battle-start
 * when `sides` gives the gauge, and the disc's when it gives the stage. Each watched value once,
 * in the order the plan first reads it. */
export function directEntry(
  entry: EntryNumbers,
  routine: RoutineBuild,
  sides: EntrySides,
  battleChecks: readonly RamCheck[],
): DirectEntry {
  const boot = takeover(entry, routine)
  const parked = park(entry, boot, sides, battleChecks)
  const known = new Set(boot.watch.map((ref) => ref.name))
  const watch = [...boot.watch, ...parked.watch.filter((ref) => !known.has(ref.name))]
  return { ...withHides([...boot.steps, ...parked.steps], sides), notes: parked.notes, watch }
}
