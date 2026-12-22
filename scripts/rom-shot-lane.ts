// A stream a lane writes, for npm run rom:shots -- --stream <file.jsonl> [--scenes <name>] (#128):
// the rows of a snapshot in src/gen3/__snapshots__/, row 0 with the trainers and parties and then
// one instruction per row, so a lane copies a snapshot and edits a row. The file lies under build/,
// out of the tracked tree. --scenes takes the scenes from a named stream with as many ops, so an op
// swapped for another keeps the scene the swap would take away; without it the file's own stream
// gives them. Plain Node: the encoding lives in scripts/rom-shot-stream.ts.
import { readFileSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'
import { parseArgs } from 'node:util'

import type { Background, Instruction, Stream } from '../src/gen3/stream/instructions.ts'
import { REPO_DIR, strictlyInside } from './rom-paths.ts'

const SUFFIX = '.jsonl'

export interface LaneArgs {
  /** The stream's file, as an absolute path. */
  readonly file: string
  /** The stream whose scenes the run checks, by name, or undefined for the file's own. */
  readonly scenes: string | undefined
}

export interface ShotArgs {
  /** The named streams, as given; scripts/rom-shot.ts checks them. */
  readonly names: string[]
  readonly lane: LaneArgs | undefined
}

/**
 * The lane of --stream and --scenes: undefined without a stream; --scenes alone is refused, and the
 * file must be a .jsonl under build/.
 */
export function laneOf(
  stream: string | undefined,
  scenes: string | undefined,
  buildDir: string = join(REPO_DIR, 'build'),
  cwd: string = process.cwd(),
): LaneArgs | undefined {
  if (stream !== undefined) return { file: laneFile(resolve(cwd, stream), buildDir), scenes }
  if (scenes === undefined) return undefined
  throw new Error(
    `--scenes ${scenes} gives a lane’s stream its scenes; name the stream with --stream <file${SUFFIX}>`,
  )
}

/** Splits --stream and --scenes from the names of the streams. */
export function parseLaneArgs(
  argv: string[],
  buildDir: string = join(REPO_DIR, 'build'),
  cwd: string = process.cwd(),
): ShotArgs {
  const { values, positionals } = parseArgs({
    args: argv,
    options: { stream: { type: 'string' }, scenes: { type: 'string' } },
    allowPositionals: true,
  })
  return { names: positionals, lane: laneOf(values.stream, values.scenes, buildDir, cwd) }
}

function laneFile(file: string, buildDir: string): string {
  if (!strictlyInside(buildDir, file)) {
    throw new Error(
      `--stream ${file} lies outside ${buildDir}; a lane’s stream stays out of the tracked tree`,
    )
  }
  if (!file.endsWith(SUFFIX)) {
    throw new Error(
      `--stream ${file} is no ${SUFFIX} file; a lane’s stream has the rows of src/gen3/__snapshots__/`,
    )
  }
  return file
}

type Row = Readonly<Record<string, unknown>>

function readRow(line: string, at: number, file: string): Row {
  try {
    return JSON.parse(line) as Row
  } catch (error) {
    throw new Error(`${file}: row ${String(at)} is no JSON`, { cause: error })
  }
}

// An instruction row without its log line; a fallback row says what the backend left out and
// carries no instruction.
function instructionOf(row: Row, at: number, file: string): Instruction[] {
  const instruction = Object.fromEntries(Object.entries(row).filter(([key]) => key !== 'line'))
  if (typeof row.op === 'string') return [instruction as unknown as Instruction]
  if (typeof row.fallback === 'string') return []
  throw new Error(`${file}: row ${String(at)} holds neither an op nor a fallback`)
}

// The marks that a row 0 names (#218, #219); the encoder refuses a background it does not know.
const marksOf = ({ hpNumbers, background }: Row): Pick<Stream, 'hpNumbers' | 'background'> => ({
  ...(hpNumbers === true ? { hpNumbers } : {}),
  ...(background === undefined ? {} : { background: background as Background }),
})

/** The stream of a lane's file; the encoder checks each instruction's fields. */
export function readLaneStream(text: string, file: string): Stream {
  const rows = text
    .split('\n')
    .filter((line) => line.trim() !== '')
    .map((line, at) => readRow(line, at, file))
  const [head, ...rest] = rows
  if (head?.trainers === undefined || head.parties === undefined) {
    throw new Error(`${file}: row 0 holds no trainers and parties`)
  }
  return {
    battleType: (head.battleType ?? 'single') as Stream['battleType'],
    ...marksOf(head),
    trainers: head.trainers as Stream['trainers'],
    parties: head.parties as Stream['parties'],
    instructions: rest.flatMap((row, at) => instructionOf(row, at + 1, file)),
  }
}

export interface Lane {
  /** The run's name: lane- and the file's base name, which no other run of rom:shots takes. */
  readonly name: string
  readonly stream: Stream
  readonly scenes: string | undefined
}

/** The lane's stream from its file. */
export function readLane({ file, scenes }: LaneArgs): Lane {
  const stream = readLaneStream(readFileSync(file, 'utf8'), file)
  return { name: `lane-${basename(file, SUFFIX)}`, stream, scenes }
}

export interface LanePlay {
  readonly name: string
  readonly bytes: Uint8Array
  /** The stream the run plays, decoded from its bytes. */
  readonly stream: Stream
  /** The stream whose scenes the run checks. */
  readonly scenes: Stream
}

/** What a lane's play needs of scripts/rom-shot-stream.ts, which plain Node cannot load. */
interface LaneShot {
  laneBytes(stream: Stream): Uint8Array
  decodeStream(bytes: Uint8Array): Stream
}

/** The lane's stream as the run plays it, with the scenes of the stream --scenes names. */
export function lanePlay(
  lane: Lane,
  shot: LaneShot,
  named: (name: string) => Uint8Array[],
): LanePlay {
  const bytes = shot.laneBytes(lane.stream)
  const stream = shot.decodeStream(bytes)
  if (lane.scenes === undefined) return { name: lane.name, bytes, stream, scenes: stream }
  const streams = named(lane.scenes)
  const [only] = streams
  if (streams.length !== 1 || only === undefined) {
    throw new Error(
      `--scenes ${lane.scenes} names ${String(streams.length)} streams; it takes one test replay id or hand-made`,
    )
  }
  const scenes = shot.decodeStream(only)
  const own = stream.instructions.length
  const theirs = scenes.instructions.length
  if (own !== theirs) {
    throw new Error(
      `${lane.name} holds ${String(own)} ops and ${lane.scenes} holds ${String(theirs)}; --scenes takes the scenes of a stream with as many ops`,
    )
  }
  return { name: lane.name, bytes, stream, scenes }
}
