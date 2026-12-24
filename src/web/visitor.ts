// The lines both pages show a visitor (#59): for each failure, what went wrong and what to do
// next. The module's own words stay as the detail, which the pages show under "Details", so the
// build commands stay on the page for whoever runs the dev server. A line's values come from
// other people's replays, links and files: the pages write a line as text, a value fills its slot
// once, and a value from outside is cut to SLOT_LONGEST characters. A line whose entry says so
// gets the report link (report-link.ts).
import { PLAYED_GENS_TEXT } from '../gen3/backend'
import { Gen3Error, GenerationRefusal } from '../gen3/errors'
import { BpsError } from '../patch/bps-format'
import { SlotError, SlotMismatchError } from '../patch/slot'
import { AlikeRefusal, GameTypeRefusal, ScriptError } from '../script/errors'
import { lineNumber } from '../script/lines'
import { ReplayError } from '../script/replay'
import { EmulatorError } from './emulator'
import type { EnvironmentProblem } from './environment'
import { FetchError } from './fetch'
import { fillLine, SLOT_LONGEST } from './fill-line'
import { messageOf } from './message'
import {
  FILE_WORDS,
  fileTooLargeValues,
  isShowdown,
  LINK_WORDS,
  showdownLine,
} from './replay-lines'
import {
  ExampleLoadError,
  FileReadError,
  FileSizeError,
  type ReplayPlace,
  type ReplaySource,
  SessionError,
} from './replay-choice'
import { ReplayInputError } from './replay-input'
import { clip } from './report-link'
import { BuildMismatchError, DumpRefusal } from './rom'
import {
  JOIN_AGAIN,
  MemoryRefusal,
  RunFailure,
  type RunFailureKind,
  START_AGAIN,
} from './wasm/failures'
import { WASM_FILES } from './wasm/files'

/**
 * The formats the viewer plays, in the backend's words, with the two families of #168; the viewer's
 * intro names them too.
 */
export const PLAYED_FORMATS = `${PLAYED_GENS_TEXT} singles and doubles, VGC and Champions among them`

const REPORT = 'Report it with the link below.'
const RELOAD = 'Reload the page. If it fails again, report it with the link below.'

/** A visitor line with its `{slot}` markers, and whether the report link shows under it. */
interface VisitorEntry {
  readonly text: string
  readonly report: boolean
}

/** Every line the pages show a visitor for a failure. */
export const VISITOR_LINES = {
  generation: {
    text: 'This replay is a Gen {gen} battle. The viewer plays {formats}.',
    report: false,
  },
  gameType: {
    text: 'This replay is not a singles or doubles battle (Showdown calls it "{gameType}"). The viewer plays singles and doubles for now.',
    report: false,
  },
  alike: {
    text: "At line {line}, this replay's battle log names two Pokémon of one team the same way, by name and details. The viewer cannot tell them apart.",
    report: false,
  },
  linkInput: { text: LINK_WORDS.linkInput, report: false },
  exampleLoad: {
    text: 'The page could not load this example. Check your connection and pick it again.',
    report: false,
  },
  linkReplay: { text: LINK_WORDS.linkReplay, report: false },
  fileReplay: { text: FILE_WORDS.fileReplay, report: false },
  fileUnread: { text: FILE_WORDS.fileUnread, report: false },
  wrongDump: { text: 'This file is not US Emerald. Pick your US Emerald dump.', report: false },
  scriptLine: {
    text: `The viewer cannot follow line {line} of this replay's battle log. ${REPORT}`,
    report: true,
  },
  game: { text: `The game cannot show this replay. ${REPORT}`, report: true },
  showdownMissing: { text: LINK_WORDS.showdownMissing, report: false },
  showdownUnreachable: { text: LINK_WORDS.showdownUnreachable, report: false },
  showdownRefused: { text: LINK_WORDS.showdownRefused, report: false },
  ownFile: {
    text: `The page could not load its game file {file} ({status}). ${RELOAD}`,
    report: true,
  },
  /** As `ownFile`, for a script whose failed load names no status. */
  ownScript: { text: `The page could not load its game file {file}. ${RELOAD}`, report: true },
  buildMismatch: { text: `The site's game files do not match each other. ${RELOAD}`, report: true },
  gameStopped: { text: `The game stopped during this replay. ${REPORT}`, report: true },
  /** The live page's words for the two lines above that name a replay (#230). */
  battleStopped: { text: `The game stopped during this battle. ${REPORT}`, report: true },
  battle: { text: `The game cannot show this battle. ${REPORT}`, report: true },
  insecure: { text: 'This page needs HTTPS. Open {address}.', report: false },
  isolation: {
    text: `Your browser did not isolate this page, so the game cannot run. ${RELOAD}`,
    report: true,
  },
  fileTooLarge: { text: FILE_WORDS.fileTooLarge, report: false },
  /** The end of a failed pick's line while a game plays (#69), on a page that tells END. */
  playsOn: { text: 'The game plays on with {replay}.', report: false },
  /** The same on a page that cannot tell END: true while the game plays and after its end. */
  holds: { text: 'The emulator holds {replay}.', report: false },
  /** The end of a failed pick's line while no game plays: the pick the next Start plays (#129). */
  startPlays: { text: 'Start plays {replay}.', report: false },
  /** A module's words that speak to visitors already: Start, memory, the emulator. */
  kept: { text: '{words}', report: false },
  unknown: { text: `The page hit a problem it has no line for. ${REPORT}`, report: true },
} as const satisfies Record<string, VisitorEntry>

type LineName = keyof typeof VISITOR_LINES
type Values = Readonly<Record<string, string>>

/** What a page shows for a failure: the visitor line, the module's words, and the report link. */
export interface VisitorLine {
  readonly line: string
  /** The module's own words, for "Details". */
  readonly detail: string
  /** Whether the report link shows under the line. */
  readonly report: boolean
  /** The replay the report names, when the failure belongs to one. */
  readonly replay?: string
}

interface Match {
  readonly name: LineName
  readonly values?: Values
}

export { fillLine }

/** What a rule knows besides the error: the pick's source and the words the page shows today. */
interface Context {
  readonly source: ReplaySource | undefined
  readonly words: string
}

type Rule = (error: unknown, context: Context) => Match | undefined

const RUN_LINES: Readonly<Record<RunFailureKind, LineName>> = {
  glue: 'ownScript',
  stopped: 'gameStopped',
  returned: 'gameStopped',
  mismatch: 'buildMismatch',
  instantiate: 'buildMismatch',
  write: 'game',
  memory: 'kept',
}

const REPLAY_LINES: Partial<Record<ReplaySource, LineName>> = {
  link: 'linkReplay',
  file: 'fileReplay',
}

const fileOf = (url: string): string => url.replace(/[?#].*$/, '').replace(/^.*\//, '')

function fetchMatch({ url, status }: FetchError): Match {
  if (!isShowdown(url)) {
    const answered = status === undefined ? 'no answer' : String(status)
    return { name: 'ownFile', values: { file: fileOf(url), status: answered } }
  }
  return { name: showdownLine(status), values: { status: String(status) } }
}

const KEPT = [MemoryRefusal, EmulatorError, SessionError]
const MISMATCHES = [BuildMismatchError, SlotMismatchError, BpsError]
// By its name: a browser without WebAssembly still loads this module and shows its lines.
const isCompileError = (error: unknown): boolean =>
  error instanceof Error && error.name === 'CompileError'
const isOne = (error: unknown, kinds: readonly (abstract new (...args: never) => Error)[]) =>
  kinds.some((kind) => error instanceof kind)

const named = (name: LineName, test: (error: unknown) => boolean): Rule => {
  const match = { name }
  return (error) => (test(error) ? match : undefined)
}

/** The rules in order: a typed refusal before its parent, the build mismatch before RomError. */
const RULES: readonly Rule[] = [
  (error) =>
    error instanceof GenerationRefusal
      ? { name: 'generation', values: { gen: String(error.gen), formats: PLAYED_FORMATS } }
      : undefined,
  (error) =>
    error instanceof GameTypeRefusal
      ? { name: 'gameType', values: { gameType: clip(error.gameType, SLOT_LONGEST) } }
      : undefined,
  (error) =>
    error instanceof AlikeRefusal
      ? { name: 'alike', values: { line: String(lineNumber(error.line)) } }
      : undefined,
  (error, { source }) => {
    const name = source === undefined ? undefined : REPLAY_LINES[source]
    return error instanceof ReplayError && name !== undefined ? { name } : undefined
  },
  (error) =>
    error instanceof ScriptError
      ? { name: 'scriptLine', values: { line: String(lineNumber(error.line)) } }
      : undefined,
  named('buildMismatch', (error) => isOne(error, MISMATCHES) || isCompileError(error)),
  named('game', (error) => error instanceof Gen3Error || error instanceof SlotError),
  named('wrongDump', (error) => error instanceof DumpRefusal),
  named('linkInput', (error) => error instanceof ReplayInputError),
  named('exampleLoad', (error) => error instanceof ExampleLoadError),
  (error) => (error instanceof FetchError ? fetchMatch(error) : undefined),
  (error, { words }) =>
    error instanceof RunFailure
      ? { name: RUN_LINES[error.kind], values: { words, file: fileOf(WASM_FILES.glue) } }
      : undefined,
  named('fileUnread', (error) => error instanceof FileReadError),
  (error) =>
    error instanceof FileSizeError
      ? { name: 'fileTooLarge', values: fileTooLargeValues(error) }
      : undefined,
  (error, { words }) => (isOne(error, KEPT) ? { name: 'kept', values: { words } } : undefined),
]

const placeOf = ({ source, replay }: SessionError): ReplayPlace | undefined =>
  source === undefined || replay === undefined ? undefined : { source, replay }

/** The module's error under the steps, and the place the outermost step that names one gives. */
function unwrap(error: unknown): { root: unknown; place: ReplayPlace | undefined } {
  let root = error
  let place: ReplayPlace | undefined
  while (root instanceof SessionError) {
    place ??= placeOf(root)
    if (root.cause === undefined) break
    root = root.cause
  }
  return { root, place }
}

/**
 * The line for `error`, a thrown value or a RunFailure; `place` names the replay when the error
 * names none, as a run's failure does.
 */
export function visitorLine(error: unknown, place?: ReplayPlace): VisitorLine {
  const { root, place: own } = unwrap(error)
  const at = own ?? place
  const context: Context = { source: at?.source, words: messageOf(error) }
  let match: Match = { name: 'unknown' }
  for (const rule of RULES) {
    const found = rule(root, context)
    if (found !== undefined) {
      match = found
      break
    }
  }
  const entry: VisitorEntry = VISITOR_LINES[match.name]
  const line = fillLine(entry.text, match.values ?? {})
  const replay = at === undefined ? {} : { replay: at.replay }
  return { line, detail: messageOf(error), report: entry.report, ...replay }
}

/** The lines of `visitorLine` that name a replay, as the live page says them of its battle. */
const BATTLE_LINES = new Map<string, VisitorEntry>([
  [VISITOR_LINES.gameStopped.text, VISITOR_LINES.battleStopped],
  [VISITOR_LINES.game.text, VISITOR_LINES.battle],
])

/** The words for the live page, which has no Start button. */
const joining = (words: string): string => words.replace(START_AGAIN, JOIN_AGAIN)

/** `visitorLine` for the live page, which plays a battle and no replay (#230). */
export function battleLine(error: unknown): VisitorLine {
  const shown = visitorLine(error)
  const line = BATTLE_LINES.get(shown.line)?.text ?? joining(shown.line)
  return { ...shown, line, detail: joining(shown.detail) }
}

/** The game a failed pick names (#69): the replay it plays, and whether its page tells END. */
export interface PlayingGame {
  /** The replay label of the game's replay (label.ts, #90). */
  readonly replay: string
  /** False on a page that counts a game past END as playing, as the emulator page does. */
  readonly tellsEnd: boolean
}

/** The end of a failed pick's line: the game that plays, or else the pick Start plays, if any. */
function pickEnding(
  playing: PlayingGame | undefined,
  held: string | undefined,
): string | undefined {
  if (playing !== undefined) {
    const ending = playing.tellsEnd ? VISITOR_LINES.playsOn : VISITOR_LINES.holds
    return fillLine(ending.text, { replay: clip(playing.replay, SLOT_LONGEST) })
  }
  if (held === undefined) return undefined
  return fillLine(VISITOR_LINES.startPlays.text, { replay: clip(held, SLOT_LONGEST) })
}

/**
 * The line for a pick, a Load or a file that failed. While a game plays, it names the replay that
 * game plays, so the failure never reads as the game's (#69): it plays on with it on a page that
 * tells END, and the emulator holds it on a page that cannot, since there the game may stand past
 * its end. While none plays, it names `held`, the label of the pick the page shows, which the next
 * Start plays (#129).
 */
export function pickFailureLine(
  error: unknown,
  playing: PlayingGame | undefined,
  held?: string,
): VisitorLine {
  const shown = visitorLine(error)
  const ending = pickEnding(playing, held)
  return ending === undefined ? shown : { ...shown, line: `${shown.line} ${ending}` }
}

/**
 * The words "Details" shows under `shown`: its detail, or none when the detail repeats the line
 * word for word, as a kept line's does. Both pages show a line through this rule.
 */
export const detailShown = ({ line, detail }: VisitorLine): string =>
  detail === line ? '' : detail

const ENVIRONMENT_LINES: Readonly<Record<EnvironmentProblem['kind'], LineName>> = {
  insecure: 'insecure',
  isolation: 'isolation',
  // These two name the browsers that can; they speak to visitors already.
  workers: 'kept',
  suspension: 'kept',
}

/** The line for what keeps the page from running, with the page's own `https:` address. */
export function environmentLine(
  problem: EnvironmentProblem,
  { host, pathname }: { readonly host: string; readonly pathname: string },
): VisitorLine {
  const entry: VisitorEntry = VISITOR_LINES[ENVIRONMENT_LINES[problem.kind]]
  const values = { address: `https://${host}${pathname}`, words: problem.detail }
  return { line: fillLine(entry.text, values), detail: problem.detail, report: entry.report }
}
