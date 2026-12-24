// The list of what Black 2 leaves out of a running battle (#241): the rows of a build in the text of
// the log as Showdown wrote it, since the build reads it under the true names, and how far the list
// reaches while the game plays. A row waits for its place: it shows once every block on or before
// its log line has ended, so no row runs ahead of the game. The rows are those of the run's own
// build, so a message that arrives while blocks play adds none. The sets of the foe's that never
// showed wait for the battle's end. No DOM.
import type { Gen5Fallback } from '../../gen5/backend/fallbacks.ts'
import type { Gen5Block, Gen5Replay } from '../../gen5/backend/replay.ts'
import type { RunPlan } from '../../gen5/hook.ts'
import type { NotShownRow } from '../not-shown-list.ts'
import { type NotShownList, notShownList } from '../not-shown-parts.ts'
import type { Running } from './live-progress.ts'
import { notShownRows } from './not-shown.ts'

/** The rows of `replay` with the text of `log` at each row's line. The `set` fallbacks of the start
 * stay out; `after` holds those the whole log settles. */
export function liveRows(
  replay: Pick<Gen5Replay, 'dropped' | 'fallbacks'>,
  log: string,
  after: readonly Gen5Fallback[] = [],
): NotShownRow[] {
  const lines = log.split('\n')
  const dropped = replay.dropped.map((line) => ({ ...line, text: lines[line.line] ?? line.text }))
  const fallbacks = [...replay.fallbacks.filter(({ kind }) => kind !== 'set'), ...after]
  return notShownRows({ dropped, fallbacks }, lines)
}

/** What the list reads of the battle the page follows. */
export interface Followed {
  rows: () => readonly NotShownRow[]
  endRows: () => readonly NotShownRow[]
  waits: () => number
}

/** A round as the list follows it: its run, its rows, and the first log line, from 0, of the
 * blocks that wait for a later round. */
interface Round {
  readonly plan: RunPlan
  readonly blocks: readonly Gen5Block[]
  readonly rows: readonly NotShownRow[]
  readonly waiting: number
}

/** The first log line, from 0, that the game has not played whole as the run begins its step
 * `step`: of the blocks whose wait ends at that step or later, and of those that wait. */
function reachAt({ plan, blocks, waiting }: Round, step: number): number {
  const open = blocks.filter(
    ({ name }) => plan.steps.findIndex((s) => s.kind === 'until' && s.name === name) >= step,
  )
  return Math.min(waiting, ...open.flatMap(({ lines }) => lines))
}

export class LiveList {
  private round: Round | undefined
  private kept = false
  private readonly write: (list: NotShownList) => void

  constructor(write: (list: NotShownList) => void) {
    this.write = write
  }

  /** A run goes to the game: the entry shows the empty list, a round brings its rows, and the
   * close of a menu leaves the list as it is. */
  queued({ kind, plan, blocks = [] }: Running, follow: Followed): void {
    this.round = undefined
    if (kind === 'entry') this.show([])
    if (kind !== 'round') return
    this.round = { plan, blocks, rows: follow.rows(), waiting: follow.waits() }
    this.at(0)
  }

  /** The run in hand begins its step `step`; infinity once it ended. */
  at(step: number): void {
    const { round } = this
    if (round === undefined) return
    const reach = reachAt(round, step)
    // A row counts its line from 1, the reach from 0.
    this.show(round.rows.filter(({ line }) => line <= reach))
  }

  /** The battle ended and every block played. */
  ended(follow: Followed): void {
    this.show(follow.endRows())
  }

  /** The play stopped: the list stays as it stands. */
  keep(): void {
    this.kept = true
  }

  private show(rows: readonly NotShownRow[]): void {
    if (!this.kept) this.write(notShownList(rows))
  }
}
