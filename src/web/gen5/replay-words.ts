// The Gen 5 page's sentences about the replay it plays (#111, #220): the load, each block, the
// battle's end at the last scene (lane plan D11), a stop with the block and its log lines, and the
// refusals of a run queued from outside (D14), a save (D15) and a bad frame count. Each is pinned
// whole in replay-words.test.ts.
import type { ReplayEnd } from '../../gen5/backend/end.ts'
import { type Gen5Block, PLAYED_GENS_TEXT } from '../../gen5/backend/replay.ts'
import { logLines } from '../../script/lines.ts'
import { fromTurn, pastEndLine } from '../turn-lines.ts'

/** The status line before the dump's pick, as index.html holds it. */
export const WAITING = 'Waiting for a dump.'

/** The picker's first option, which plays no replay (lane plan D5). */
export const NO_REPLAY = 'None: start the game only'

export const OUTSIDE_RUN = 'A run is already queued, so the page plays no replay.'

export const SAVE_REFUSED =
  'A replay plays from power-on with no save. Remove ?save= from the address to play one.'

export const loadingLine = (label: string) => `Loading ${label}.`

/** A jump to `turn` is on its way (#223). */
export const goingLine = (label: string, turn: number) => `Running ${label}${fromTurn(turn)}.`

/** The block in hand of `blocks`, or the wait at the first menu before the first block; after a
 * jump, with the turn it went to (#223). */
export function playingLine(label: string, block: number, blocks: number, from?: number): string {
  if (block === 0) return `${label}: waiting at the first action menu.`
  const run = from === undefined ? label : `Running ${label}${fromTurn(from)}`
  return `${run}: block ${String(block)} of ${String(blocks)}.`
}

/** A jump that did not arrive (#223): the turn, the block it stopped at, if one, and why. */
export function jumpFailedLine(turn: number, block: string | undefined, failed: string): string {
  const at = block === undefined ? '' : ` at ${block}`
  return `The jump to turn ${String(turn)} stopped${at}: ${failed}`
}

export const noJumpLine = (why: string) => `The page cannot jump to a turn in this battle: ${why}`

/** A picked replay's link turn, before the game starts (#223). Turn 0 is the beginning, which a
 * pick without a turn plays. */
export const PICKED_WORDS = {
  picked: (label: string, turn: number) =>
    turn === 0 ? WAITING : `Picked ${label},${fromTurn(turn)}. Pick your dump to play it.`,
  pastEnd: (label: string, turn: number, last: number) =>
    `${pastEndLine(label, turn, last)} Pick your dump to play it from the beginning.`,
}

function resultLine({ result }: ReplayEnd): string {
  if (result === undefined) return 'The log names no winner.'
  return result.kind === 'tie' ? 'The battle ended in a tie.' : `${result.name} won.`
}

/** Who won, the simulator's messages after the last turn, and the last scene the game holds. */
export function endLine(end: ReplayEnd): string {
  const messages = end.messages.map(({ text }) => text)
  return [resultLine(end), ...messages, 'Black 2 holds the last scene.'].join(' ')
}

/** Where the play stopped: the block with its log lines counted from 1, when the stop was in
 * one, and the hook's reason. */
export function stoppedLine(
  block: Pick<Gen5Block, 'name' | 'lines'> | undefined,
  failed: string,
): string {
  if (block === undefined) return `The replay stopped: ${failed}`
  return `The replay stopped at ${block.name} (${logLines(block.lines)}): ${failed}`
}

/** Beside the closed choice, once a replay failed before the run could take another one (#242). */
export const STRANDED_NOTE = 'To watch another replay, reload the page.'

export const entryFailedLine = (failed: string) => `Black 2 did not reach the battle: ${failed}`

export const LOADING_LINK = loadingLine('the replay link')
export const LOADING_FILE = loadingLine('the replay file')

/** A link's or a file's replay is in (#220), with the link's turn, if one (#223). */
export function loadedLine(label: string, turn: number | undefined, lastTurn: number): string {
  if (turn === undefined || turn === 0) return `Loaded ${label}. ${WAITING}`
  const said =
    turn > lastTurn ? pastEndLine('It', turn, lastTurn) : `It plays from turn ${String(turn)}.`
  return `Loaded ${label}. ${said} ${WAITING}`
}

export const generationLine = (gen: number) =>
  `This replay is a Gen ${String(gen)} battle. Black 2 plays ${PLAYED_GENS_TEXT}.`

export const loadFailedLine = (label: string, message: string) =>
  `The page could not build ${label}: ${message}`

export const everyRefused = (value: string) =>
  `The address asks for a frame every "${value}" frames, which is no whole number above 0, so the page does not start the game.`
