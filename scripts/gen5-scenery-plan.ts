// The pure part of scripts/gen5-scenery-run.ts (#273): which background shows at which place of the
// battle, the run of one change between two marks, and what differs in the battle after it.
import type { RunPlan } from '../src/gen5/hook.ts'
import { type MacroStep, mark, press, wait } from '../src/gen5/macro.ts'
import type { MenuPick } from '../src/gen5/menu.ts'
import { answered } from '../src/gen5/replay-plan.ts'
import {
  type ChangeNumbers,
  POSE_FRAMES,
  type SceneryChange,
  scenerySteps,
} from '../src/gen5/scenery.ts'
import type { SceneryBuild } from '../src/gen5/scenery-order.ts'

/** The client's words that the routine copies aside and puts back: the command it runs, the step
 * inside that command and its own step. */
export const CLIENT_WORDS = ['cmdProc', 'cmdSeq', 'mainSeq'] as const

/** Frames a list of the menu takes to slide in. */
export const LIST_FRAMES = 40

/** An A press at a menu whose cursor shows, with the time for what it opens. */
export const pressed = (name: string): MacroStep[] => [press('A'), wait(LIST_FRAMES), mark(name)]

/** Frames the client may take to answer the last menu: a double asks for a move and a target for
 * each of two Pokémon. */
export const PICK_LIMIT = 900

/** Frames each A press of the last pick is held. */
const HELD = 4

/** From the last menu into the move list, then A until the client answered. */
export function lastPickSteps(setup: Parameters<typeof answered>[0]): MacroStep[] {
  const taken: MacroStep = {
    kind: 'until',
    name: 'taken',
    checks: [answered(setup)],
    holdFor: 1,
    limit: PICK_LIMIT,
    mash: { buttons: ['A'], every: LIST_FRAMES, hold: HELD },
  }
  return [...pressed('moves-again'), taken, mark('picked')]
}

/** What the answer of the last menu lacks: a move, so that the menu is known to have taken it. */
export const pickProblems = (picks: readonly MenuPick[]): string[] =>
  picks.some(({ kind }) => kind === 'move') ? [] : ['the last menu gave no move']

/** The blocks played before each change of the last part. */
export const PART_BLOCKS = 8

/** How many times a battle plays PART_BLOCKS blocks: the double's test replay is the shorter. */
export const partsOf = (style: 'single' | 'double') => (style === 'single' ? 3 : 2)

/** The backgrounds a battle shows at each of its places. */
export interface ChangeScenes {
  /** At the first menu, one after another. */
  first: string[]
  /** At the open move list. */
  moves: string
  /** With the menu closed and the client idle. */
  idle: string
  /** Once after each part of played blocks. */
  after: string[]
  /** At a menu opened after them. */
  last: string
}

/** The places after the first menu but the parts: the move list, the idle client, the last menu. */
const LATER = 3

/** The fewest backgrounds a run takes: one at the first menu, and one for each later place. */
export const LEAST_CHANGES = 1 + LATER + partsOf('single')

/** Gives the last backgrounds to the places after the first menu, and all others to it. */
export function changeScenes(backgrounds: readonly string[], parts: number): ChangeScenes {
  const at = backgrounds.length - LATER - parts
  const [moves, idle, ...rest] = backgrounds.slice(Math.max(at, 0))
  const last = rest.at(-1)
  if (at < 1 || moves === undefined || idle === undefined || last === undefined) {
    throw new Error('too few backgrounds for the places of the battle')
  }
  return { first: backgrounds.slice(0, at), moves, idle, after: rest.slice(0, -1), last }
}

/** Frames from the change's end to its frame, for the new scenery's own movement to start. */
export const SETTLE = 24

/** One change from the next frame, between a mark before it and one of the settled scenery. */
export function changeRun(
  numbers: ChangeNumbers,
  build: SceneryBuild,
  change: SceneryChange,
  name: string,
): RunPlan {
  const steps = [
    mark(`${name}-before`),
    ...scenerySteps(numbers, build, change),
    wait(SETTLE),
    mark(`${name}-${change.background}`),
  ]
  return { steps, startFrame: 0, watch: [], stateMarks: [] }
}

/** The steps of a change with a pose, with a mark at the pose's first frame: the moment the page asks
 * for a picture. */
export function posedSteps(steps: readonly MacroStep[], name: string): MacroStep[] {
  const at = steps.findIndex((step) => step.kind === 'until' && step.name === 'posed')
  if (at < 0) throw new Error(`the change has no pose for ${name}`)
  return [...steps.slice(0, at + 1), mark(name), ...steps.slice(at + 1)]
}

/** The walk of the pictures in one run: each of `places` quick and posed with its mark, then the
 * background `back` quick with no pose, between a mark before it and one of the settled scenery. */
export function walkRun(
  numbers: ChangeNumbers,
  build: SceneryBuild,
  at: Omit<SceneryChange, 'background' | 'quick' | 'pose'>,
  { name, places, back }: { name: string; places: readonly string[]; back: string },
): RunPlan {
  const quick = { ...at, quick: true }
  const walk = places.flatMap((background, i) => {
    const steps = scenerySteps(numbers, build, { ...quick, background, pose: POSE_FRAMES })
    return posedSteps(steps, `${name}-${String(i + 1).padStart(2, '0')}-${background}`)
  })
  const steps = [
    mark(`${name}-before`),
    ...walk,
    ...scenerySteps(numbers, build, { ...quick, background: back }),
    wait(SETTLE),
    mark(`${name}-after`),
  ]
  return { steps, startFrame: 0, watch: [], stateMarks: [] }
}

/** The frames that the change took, from the run's two marks. */
export function changeFrames(marks: readonly { frame: number }[]): number | undefined {
  const [before, shown] = marks
  return before && shown ? shown.frame - before.frame - SETTLE : undefined
}

type Side = 'near' | 'far'

/** What must stay the same through a change: each Pokémon's bytes by side and party order, the
 * client's words that the routine puts back, and what a pose takes from the view
 * (gen5-scenery-view.ts), all in hex. */
export interface SceneryReading {
  parties: Readonly<Record<Side, readonly string[]>>
  client: Readonly<Record<string, string>>
  view: Readonly<Record<string, string>>
}

/** What differs between the reading before a change and the one after it, by name. */
export function changeProblems(before: SceneryReading, after: SceneryReading): string[] {
  const mons = (['near', 'far'] as const).flatMap((side) => {
    const [was, is] = [before.parties[side], after.parties[side]]
    return Array.from({ length: Math.max(was.length, is.length) }, (_, i) => i)
      .filter((i) => was[i] !== is[i])
      .map((i) => `${side} party Pokémon ${String(i + 1)} differs`)
  })
  const words = (['client', 'view'] as const).flatMap((part) =>
    Object.keys(before[part])
      .filter((word) => before[part][word] !== after[part][word])
      .map((word) => `the ${part}'s ${word} differs`),
  )
  return [...mons, ...words]
}
