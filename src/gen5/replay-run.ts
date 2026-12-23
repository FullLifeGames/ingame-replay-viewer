// The two runs that play a Gen 5 replay (#110, #111), as the page and scripts/gen5-replay.ts queue
// them: the direct entry from power-on to the first action menu, then, once the entry ended and
// the player's adapter was read from main RAM, the play of every block from MOMENT_GAP frames
// after the entry's mark `battle`. Both runs come from src/gen5/replay-plan.ts. Pure: no Node, no
// DOM; plain Node loads it, since nothing here imports src/script/build.ts.
import type { Player } from '../script/types.ts'
import type { Gen5Replay } from './backend/replay.ts'
import { battleRefs } from './battle-check.ts'
import type { Bw2Numbers } from './bw2-numbers.ts'
import { PARK } from './direct-takeover.ts'
import type { RunPlan } from './hook.ts'
import { routeSlice, wait } from './macro.ts'
import { pkmFormat } from './pkm-members.ts'
import {
  BLOCK_LIMIT,
  checkReplay,
  HP_BEFORE,
  menuSteps,
  replayEntry,
  replayPlan,
} from './replay-plan.ts'
import type { RoutineBuild } from './routine-order.ts'

/** Frames from the session's mark `battle` to the moment's start: room for the script's reading
 * of the battle. E-5's runs queued the moment about 35 frames after the mark on the build machine;
 * ten seconds at the DS's pace leave room for a faster core. */
export const MOMENT_GAP = 600

/** Frames before the menu's answer when a turn is asked for. A jump needs none of MOMENT_GAP,
 * which keeps the marks of two plain runs at the same frames. */
const MENU_SETTLE = 30

/** A mark of an ended run, by name and emulated frame. */
type RunMark = Readonly<{ name: string; frame: number }>

/** The frame the moment's plan starts at: MOMENT_GAP frames after the session's mark `battle`,
 * or undefined for a session with no such mark. */
export function momentStart(marks: readonly RunMark[]): number | undefined {
  const battle = marks.findLast((mark) => mark.name === 'battle')
  return battle === undefined ? undefined : battle.frame + MOMENT_GAP
}

/** The player's adapter: the word at sAdapters, read once the battle stands at the menu. */
export function playerAdapter(numbers: Bw2Numbers, read32: (address: number) => number): number {
  const symbol = numbers.symbols.sAdapters
  if (symbol === undefined) throw new Error('bw2.json names no sAdapters')
  return read32(symbol.address)
}

/** What the entry hides beside what the replay says: the disc of a film set. */
export interface EntryOptions {
  disc?: 'hidden' | 'shown'
}

/** The first run: the direct entry from boot with the replay's parties and trainer names, the
 * battle's checks at its end, the names cut in a Pokémon as notes, and the entry's lines on the HP
 * numbers and the disc. The replay says whether the near box shows its HP numbers: it hides them on
 * percentages and shows real HP (#177, #221). The disc of a film set stays unless the option hides
 * it (#182). */
export function entryRun(
  replay: Gen5Replay,
  numbers: Bw2Numbers,
  routine: RoutineBuild,
  { disc = 'shown' }: EntryOptions = {},
): { plan: RunPlan; notes: string[]; hpNumbers: string; disc: string } {
  const refs = battleRefs(numbers)
  const entry = replayEntry(replay, {
    entry: numbers.entry,
    routine,
    format: pkmFormat(numbers),
    checks: refs.checks,
    pin: numbers.pokebw2.commit,
    gauge: replay.hpNumbers === 'hidden' ? numbers.gauge : undefined,
    stage: disc === 'hidden' ? numbers.stage : undefined,
  })
  const watch = [...entry.watch, ...refs.watch]
  const plan = { steps: entry.steps, startFrame: 0, watch, stateMarks: [], keepMarks: [PARK] }
  return { plan, notes: entry.notes, hpNumbers: entry.hpNumbers, disc: entry.disc }
}

/** The entry's part after the park, from the state that `entry`'s run kept there: the same
 * opening once more, with no power-on. */
export function againRun(entry: RunPlan): RunPlan {
  return { ...entry, steps: routeSlice(entry.steps, PARK, undefined), from: PARK }
}

/** What the second run starts from: the player's adapter, the entry's marks and, when asked, a
 * frame every `every` frames while a block waits, or the turn that a jump goes to next. */
interface PlayStart {
  adapter: number
  marks: readonly RunMark[]
  every?: number | undefined
  turn?: number | undefined
  /** Starts at the menu's answer, with no MOMENT_GAP: the run that plays the opening again. */
  now?: boolean | undefined
  /** The near side, under whose name the state at hp-before is kept. */
  side?: Player | undefined
}

/** The second run: every block from MOMENT_GAP frames after the entry's last mark `battle`. A
 * waiting block marks its first frame alone unless `every` asks for more. The state at hp-before
 * is kept for jumps. With a `turn` the run is the opening alone, which ends at that state: the
 * jump's run goes on from it (jump-run.ts). */
export function playRun(replay: Gen5Replay, numbers: Bw2Numbers, start: PlayStart): RunPlan {
  const startAt = momentStart(start.marks)
  if (startAt === undefined) throw new Error('the entry ended with no mark battle')
  const setup = {
    adapterNumbers: numbers,
    table: numbers,
    adapter: start.adapter,
    pin: numbers.pokebw2.commit,
    markEvery: start.every ?? BLOCK_LIMIT,
  }
  const run = {
    startFrame: 0,
    watch: battleRefs(numbers).watch,
    stateMarks: [],
    keepMarks: [HP_BEFORE],
    ...(start.side === undefined ? {} : { keepAs: start.side }),
  }
  if (start.turn === undefined) {
    const steps = replayPlan(replay, setup)
    if (!start.now) return { ...run, steps, startAt }
    return { ...run, steps: [wait(MENU_SETTLE), ...steps] }
  }
  checkReplay(replay, setup.pin)
  return { ...run, steps: [wait(MENU_SETTLE), ...menuSteps(setup)] }
}
