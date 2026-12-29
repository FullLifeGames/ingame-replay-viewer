// The runs of live play in Black 2 (#177), each queued from the next frame: the hold of the server
// once the direct entry stands at the battle's first menu, which belongs to the game; a round of
// new blocks, the PP and the copied moves of the Pokémon in place and the menu the request asks for;
// and the close of a menu the Showdown tab answered first. A person decides at the menu, so its wait
// has no limit (D8). The page closes a menu through cmdLimitTime (menu.ts), the first one too: the
// near client points at its actions (jump-run.ts, #262). In a Random Battle the foe's new Pokémon go
// in before the run that sends them out (#269). Pure: no Node, no DOM; every number comes
// from build/gen5/bw2.json.
import { holdWrites } from './adapter.ts'
import type { Bw2Numbers } from './bw2-numbers.ts'
import type { RunPlan } from './hook.ts'
import { mark, type MacroStep } from './macro.ts'
import { closeMenu, type Menu, openMenu, refusalBlocks, reopenable } from './menu.ts'
import { answered, type BlockSetup, blockSteps } from './replay-plan.ts'
import type { MemoryWrite } from './ram-write.ts'
import type { ServerCommand } from './server-cmd.ts'

/** The name of the wait for the player's pick. */
export const PICK = 'pick'
/** Frames the game may take to answer a closed menu. */
const CLOSE_LIMIT = 600
/** What a round plays: a line of ours first, the new blocks, then for a menu the Choice locks
 * (live-locks.ts), the PP of the Pokémon in place, a block per move, the writes of the moves they
 * copied (live-moves.ts), and the menu itself, a party list with the battle positions it fills
 * (`fillPositions`). */
export interface Round {
  readonly print?: string | undefined
  readonly blocks: readonly Parameters<typeof blockSteps>[1][]
  readonly locks?: readonly ServerCommand[] | undefined
  readonly pp?: readonly (readonly ServerCommand[])[] | undefined
  readonly moves?: readonly MemoryWrite[] | undefined
  readonly menu?: Menu | undefined
  readonly fill?: readonly number[] | undefined
}

/** A run from the next frame that logs no values: the page reads what it needs at the run's
 * end. */
const planOf = (steps: MacroStep[]): RunPlan => ({
  steps,
  startFrame: 0,
  watch: [],
  stateMarks: [],
})

const setupOf = (numbers: Bw2Numbers, adapter: number): BlockSetup => ({
  adapterNumbers: numbers,
  table: numbers,
  adapter,
})

/** The wait for the player's pick, with no limit, and its mark. */
const pickSteps = (setup: BlockSetup): MacroStep[] => [
  {
    kind: 'until',
    name: PICK,
    checks: [answered(setup)],
    holdFor: 1,
    limit: Number.POSITIVE_INFINITY,
  },
  mark('picked'),
]

/** The step at which `plan` waits for the player's pick, or undefined for a run with no menu. */
export function pickStep(plan: RunPlan): number | undefined {
  const at = plan.steps.findIndex((step) => step.kind === 'until' && step.name === PICK)
  return at === -1 ? undefined : at
}

/** The write of the copied moves of the Pokémon in place, before their menu reads them; none where
 * they hold their own. */
const movesStep = (writes: readonly MemoryWrite[] = []): MacroStep[] =>
  writes.length === 0 ? [] : [{ kind: 'write', name: 'moves', writes }]

/** What the hold finds at the battle's first menu: the writes of the moves copied by then, as by a
 * leading Imposter, and for a menu that the page closes at once the actions of its client. */
export interface FirstMenu {
  readonly moves?: readonly MemoryWrite[]
  readonly close?: number | undefined
}

/** The run once the entry ended: the hold at once, the copied moves, then the wait for the pick at
 * the battle's first menu, or that menu's close at `close` where the battle moved on while the entry
 * ran (the Showdown tab answered, or the battle ended) or the player picks on Showdown. */
export function holdRun(
  numbers: Bw2Numbers,
  adapter: number,
  { moves, close }: FirstMenu = {},
): RunPlan {
  const setup = setupOf(numbers, adapter)
  const hold: MacroStep = { kind: 'write', name: 'hold', writes: holdWrites(numbers, adapter) }
  const then = close === undefined ? pickSteps(setup) : closeRun(numbers, adapter, close).steps
  return planOf([hold, ...movesStep(moves), ...then])
}

/** A change of the scenery (scenery.ts) as a run of its own, with the client idle; at an open
 * `menu` the wait for the player's pick follows it. */
export function sceneryRun(
  numbers: Bw2Numbers,
  adapter: number,
  change: readonly MacroStep[],
  menu: boolean,
): RunPlan {
  return planOf([...change, ...(menu ? pickSteps(setupOf(numbers, adapter)) : [])])
}

/** `run` with the foe's Pokémon that join before its first step (foe-join.ts, #269): the write must
 * stand before any command of the run that sends one in. */
export function joinedRun(run: RunPlan, writes: readonly MemoryWrite[]): RunPlan {
  if (writes.length === 0) return run
  return { ...run, steps: [{ kind: 'write', name: 'joins', writes }, ...run.steps] }
}

/** The steps of a line of ours in the game's text box. Its fallbacks go unreported: the page's
 * lines hold the font's characters, and Showdown's own text shows as the font draws it. */
function printSteps(numbers: Bw2Numbers, setup: BlockSetup, print: string): MacroStep[] {
  const { blocks } = refusalBlocks(numbers, print)
  return blocks.flatMap((block) => blockSteps(setup, block, numbers.textBox))
}

/** A round: the line of ours, the blocks, and for a menu the locks, the PP, the copied moves and
 * the menu's command, then the wait for the pick. */
export function roundRun(numbers: Bw2Numbers, adapter: number, round: Round): RunPlan {
  const setup = setupOf(numbers, adapter)
  const { print, blocks, locks = [], pp, moves, menu, fill } = round
  const steps = [
    ...(print === undefined ? [] : printSteps(numbers, setup, print)),
    ...blocks.flatMap((block) => blockSteps(setup, block, numbers.textBox)),
  ]
  if (menu !== undefined) {
    if (locks.length > 0) steps.push(...blockSteps(setup, { name: 'locks', commands: locks }))
    for (const [i, commands] of (pp ?? []).entries()) {
      steps.push(...blockSteps(setup, { name: `pp${String(i + 1)}`, commands }))
    }
    steps.push(...movesStep(moves))
    const open = openMenu(numbers, adapter, { menu, fill })
    steps.push({ kind: 'write', name: `menu-${menu}`, writes: open }, ...pickSteps(setup))
  }
  return planOf(steps)
}

/** The wait for the game's answer to a closed menu. */
const closedStep = (setup: BlockSetup): MacroStep => ({
  kind: 'until',
  name: 'closed',
  checks: [answered(setup)],
  holdFor: 1,
  limit: CLOSE_LIMIT,
})

/** The close of an open menu through cmdLimitTime at the client's `actions`, the wait for the
 * game's answer, which the page leaves unread, and cmdLimitTime back to 0 whoever answered, so
 * the next menu waits again. */
export function closeRun(numbers: Bw2Numbers, adapter: number, actions: number): RunPlan {
  const setup = setupOf(numbers, adapter)
  return planOf([
    { kind: 'write', name: 'close', writes: closeMenu(numbers, actions) },
    closedStep(setup),
    { kind: 'write', name: 'reopen', writes: reopenable(numbers, actions) },
    mark('reopened'),
  ])
}
