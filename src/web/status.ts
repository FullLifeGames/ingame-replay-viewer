// The page's own words: the status line after each step, the viewer's progress line under
// "Details", and the panel above the game with the side headings it shares with the team list.
// The texts of the "Not shown in the game" list live in not-shown-list.ts. A failure's line comes from visitor.ts, and the
// words of the step that failed (replay-choice.ts, session.ts) become its detail. A line names a
// replay by its replay label (label.ts), as the example select does (#90).
import type { Side } from '../script/types'
import type { ReplaySummary } from './replay-choice'
import type { DumpSummary } from './session'
import { fromTurn, goingText, PRESS_START } from './turn-lines'
import { soundLine } from './wasm/audio'
import type { Silence } from './wasm/audio-opener'
import type { RunStatus } from './wasm/protocol'

export const READY_LINE = 'Pick your US Emerald dump, then press Start.'
export const CHECKING_LINE = 'Checking your dump and patching it. This takes a few seconds.'
export const STARTING_LINE = 'Starting the emulator.'

/**
 * A line of the page's own and the words "Details" holds under it. The status line says what
 * plays and what to press; a developer's numbers, such as a SHA1 or a byte count, wait under
 * "Details" (#69).
 */
export interface StatusLine {
  readonly line: string
  readonly detail: string
}

export const dumpLine = ({ romSha1 }: DumpSummary): StatusLine => ({
  line: 'Your dump is US Emerald, and the page patched it. Press Start.',
  detail: `The patched ROM's SHA1 is ${romSha1}.`,
})

const streamText = (bytes: number): string => `${String(bytes)} bytes of instruction stream`

/**
 * Once the emulator page started a replay. mGBA gives the page no memory read, so it cannot tell
 * END: the line holds over the game and over the black screen after its outro (#90). It carries
 * no detail: the pick's counts under "Details" already give the stream's bytes (replayDetail).
 */
export const startLine = (label: string): string => `Started ${label}.`

/** The viewer's lines while it builds the game from the dump, and once it did. */
export const BUILDING_LINE = 'Checking your dump and building the game. This takes a few seconds.'
export const BUILT_LINE =
  'Your dump is US Emerald, and the page built the game from it. Press Start.'

/**
 * Why a run plays or played without sound, in our words, as the end of its line; empty for a run
 * with sound. The running line and the END line share it (#59).
 */
export const silenceText = (silence: Silence | undefined, verb: 'plays' | 'played'): string =>
  silence === undefined ? '' : ` It ${verb} without sound: ${silence.reason}.`

/** A viewer's line with the browser's own words for a run without sound under "Details" (#90). */
const soundStatus = (
  line: string,
  silence: Silence | undefined,
  verb: 'plays' | 'played',
): StatusLine => ({ line: `${line}${silenceText(silence, verb)}`, detail: silence?.words ?? '' })

/**
 * Once the game reached END, at the win or tie line; the outro that follows belongs to no line.
 * It replaces the running line, so it keeps the reason a run had no sound.
 */
export const endedLine = (label: string, silence?: Silence): StatusLine =>
  soundStatus(`Played ${label} to the end of the battle.`, silence, 'played')

/** What the viewer's lines read of a run (run.ts's Run): its time to END and its sound. */
interface LineRun {
  /** The length of the instruction stream it plays. */
  readonly streamBytes: number
  readonly finishedMs: number | undefined
  /** The audio worklet's node; undefined for a run without sound. */
  readonly output: unknown
  readonly ring: { readonly skipped: number; readonly underruns: number }
  readonly silence: Silence | undefined
}

/**
 * The run's progress under "Details", with the stream's bytes (#69) and the sound's skips and dry
 * spells while it has sound (#47).
 */
export const progressLine = (status: RunStatus, run: LineRun): string => {
  const finished =
    run.finishedMs === undefined
      ? ''
      : ` Finished at frame ${String(status.finishedAt)} after ${(run.finishedMs / 1000).toFixed(1)} s.`
  const sound = run.output === undefined ? '' : ` ${soundLine(run.ring)}`
  const instruction = `instruction ${String(status.done)} of ${String(status.total)} (${streamText(run.streamBytes)})`
  return `Frame ${String(status.frame)}, ${instruction}, turn ${String(status.turn)}.${finished}${sound}`
}

/**
 * The progress line while a run goes to its turn: empty, and once it failed on the way, where the
 * catch-up stopped (#217).
 */
export const openingProgressLine = (
  status: RunStatus,
  run: LineRun & { readonly failure?: string | undefined },
): string => (run.failure === undefined ? '' : progressLine(status, run))

/**
 * Once a run starts: the replay it plays, by its label, the turn it started at, if not the
 * beginning, and why it plays without sound.
 */
export const runningLine = (
  picked: { readonly label: string; readonly turn?: number },
  run: Pick<LineRun, 'silence'>,
): StatusLine =>
  soundStatus(`Running ${picked.label}${fromTurn(picked.turn)}.`, run.silence, 'plays')

/**
 * The ratings of a pick, for a page without a panel (#216): the players in the order the replay
 * label names them, whichever side is near; empty for a replay without ratings.
 */
export function ratingsSentence({
  players,
  ratings,
  near,
}: Pick<ReplaySummary, 'players' | 'ratings' | 'near'>): string {
  const order: readonly Side[] = near === 'p1' ? ['near', 'far'] : ['far', 'near']
  const rated = order.flatMap((side) => {
    const rating = ratings?.[side]
    return rating === undefined ? [] : [`${players[side]} ${String(rating)}`]
  })
  return rated.length === 0 ? '' : `Ratings: ${rated.join(', ')}.`
}

/** The parts of a pick line, then what to press. */
const asksForStart = (...parts: string[]): string =>
  [...parts, PRESS_START].filter((part) => part !== '').join(' ')

/** After the user picks or loads a replay: the running game, if any, keeps its own. */
export const pickedLine = (label: string, ratings = ''): string =>
  asksForStart(`Picked ${label}.`, ratings)

/**
 * After the button for the other side, while the game holds another replay or none (#215). The
 * line names the player on the near side, since the emulator page has no panel.
 */
export const flippedLine = (label: string, near: string, ratings = ''): string =>
  asksForStart(`Picked ${label}, seen from ${near}'s side.`, ratings)

/**
 * After a Play the browser refused its sound while the page shows another pick than the run's
 * (#129): the pick still waits for Start, and the run plays on silent. The browser's words go
 * under "Details".
 */
export const pickedSilentLine = (pick: string, run: string, silence: Silence): StatusLine => ({
  line: `${pickedLine(pick)} ${run} plays on without sound: ${silence.reason}.`,
  detail: silence.words,
})

export const restartLine = (label: string): string => `Restarted ${label} from the beginning.`

/** The summary above "Not shown": the picked replay by its label, as the select names it (#90). */
export const replaySummaryLine = ({ label }: Pick<ReplaySummary, 'label'>): string => label

/** The picked replay's counts, a developer's numbers, under the page's "Details" (#90). */
export const replayDetail = ({
  instructions,
  streamBytes,
}: Pick<ReplaySummary, 'instructions' | 'streamBytes'>): string =>
  `${String(instructions)} instructions, ${streamText(streamBytes)}.`

/** A replay's counts, which "Details" shows. */
type ReplayCounts = Pick<ReplaySummary, 'instructions' | 'streamBytes'>

/**
 * Whether the page shows another pick than the one `run` plays: a pick during a run or after its
 * END shows its own summary, which stays until the next Start makes a run with its own (#90, #129).
 * A run of the test hook has no summary and never differs.
 */
export const showsOtherPick = <P extends object>(
  run: { readonly summary?: object | undefined },
  shown: P | undefined,
): shown is P => shown !== undefined && run.summary !== undefined && run.summary !== shown

/** A run as the counts see it: its summary, and its failure line once it stopped. */
interface CountedRun {
  readonly summary: ReplayCounts | undefined
  readonly failure?: string | undefined
}

/**
 * The viewer's counts under "Details" (#129): the current run's, beside its progress line, from
 * its Start until the next one, after its END too; the pick's before the first run, and for a run
 * of the test hook, whose own stream has no summary. A run that stopped keeps its counts only
 * while its own replay is shown: a new pick gives its own (#200).
 */
export const countsShown = (
  pick: ReplayCounts | undefined,
  run: CountedRun | undefined,
): string => {
  const own = run?.failure !== undefined && showsOtherPick(run, pick) ? undefined : run?.summary
  const shown = own ?? pick
  return shown === undefined ? '' : replayDetail(shown)
}

/** Whether the progress line stays empty: the run stopped and the page shows another pick (#200). */
export const progressHidden = (run: CountedRun, shown: object | undefined): boolean =>
  run.failure !== undefined && showsOtherPick(run, shown)

const SIDE_WORDS: Readonly<Record<Side, string>> = { far: 'Far side', near: 'Near side' }

/**
 * A side's heading: the panel's line (#58) and the team list's heading (#87) read the same, the
 * player's rating after the name (#216).
 */
export const sideLine = (side: Side, name: string, rating?: number): string =>
  `${SIDE_WORDS[side]}: ${name}${rating === undefined ? '' : ` (${String(rating)})`}`

/** The panel's lines (#58): far side first, as the game shows it at the top, then the turn. */
export interface PanelText {
  readonly far: string
  readonly near: string
  readonly turn: string
}

/** A run as the panel sees it: the summary of the replay it plays, if any, and its turn word. */
export interface PanelRun {
  readonly summary: ReplaySummary | undefined
  /** The turn the game reached, 0 before turn 1. */
  readonly turn: number
  /** The turn the run still goes to (#217), while it does. */
  readonly going?: number | undefined
}

function turnText(picked: ReplaySummary, running: PanelRun | undefined): string {
  // The same summary object, not the same id: two files named alike never share a panel.
  if (running?.summary !== picked) return PRESS_START
  if (running.going !== undefined) return goingText(running.going)
  return running.turn < 1 ? '' : `Turn ${String(running.turn)}`
}

/**
 * The panel for the replay the list shows. The turn is the game's while the run plays that
 * replay; for any other run, or none, the panel asks for Start.
 */
export function panelText(
  picked: ReplaySummary | undefined,
  running: PanelRun | undefined,
): PanelText {
  if (picked === undefined) return { far: '', near: '', turn: '' }
  return {
    far: sideLine('far', picked.players.far, picked.ratings?.far),
    near: sideLine('near', picked.players.near, picked.ratings?.near),
    turn: turnText(picked, running),
  }
}
