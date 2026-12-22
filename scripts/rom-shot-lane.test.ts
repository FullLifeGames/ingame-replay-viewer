import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { buildGen3Stream } from '../src/gen3/backend.ts'
import { buildBattleScript } from '../src/script/build.ts'
import { readReplay } from '../src/script/replay.ts'
import { REPO_DIR } from './rom-paths.ts'
import { lanePlay, parseLaneArgs, readLane, readLaneStream } from './rom-shot-lane.ts'
import { decodeStream, handMadeBytes, laneBytes, replayBytes } from './rom-shot-stream.ts'

const BUILD = join(REPO_DIR, 'build')
// What a lane's play takes of scripts/rom-shot-stream.ts.
const shot = { laneBytes, decodeStream }
const LANE_FILE = join(BUILD, 'rom', 'lane', '886489-no-tera.jsonl')

describe('the arguments of a lane’s stream', () => {
  it('split --stream and --scenes from the names, which stay as given', () => {
    const argv = ['994052', '--stream', LANE_FILE, '--scenes', '886489', 'hand-made']
    expect(parseLaneArgs(argv)).toEqual({
      names: ['994052', 'hand-made'],
      lane: { file: LANE_FILE, scenes: '886489' },
    })
  })

  it('give no lane without --stream, and no names when none are given', () => {
    expect(parseLaneArgs([])).toEqual({ names: [], lane: undefined })
    expect(parseLaneArgs(['--stream', LANE_FILE])).toEqual({
      names: [],
      lane: { file: LANE_FILE, scenes: undefined },
    })
  })

  it('take a path relative to the folder the run starts in', () => {
    const relative = join('build', 'rom', 'lane', '886489-no-tera.jsonl')
    expect(parseLaneArgs(['--stream', relative], BUILD, REPO_DIR).lane?.file).toBe(LANE_FILE)
  })

  it('refuse --scenes without --stream, by name', () => {
    expect(() => parseLaneArgs(['--scenes', '886489'])).toThrow(
      '--scenes 886489 gives a lane’s stream its scenes; name the stream with --stream <file.jsonl>',
    )
  })

  it('refuse a stream outside build/, which keeps it out of the tracked tree', () => {
    const tracked = join(REPO_DIR, 'src', 'gen3', '__snapshots__', 'smogtours-gen9ou-886489.jsonl')
    expect(() => parseLaneArgs(['--stream', tracked])).toThrow(
      `--stream ${tracked} lies outside ${BUILD}; a lane’s stream stays out of the tracked tree`,
    )
    const climbs = join(BUILD, '..', 'src', 'lane.jsonl')
    expect(() => parseLaneArgs(['--stream', climbs])).toThrow('lies outside')
  })

  it('refuse a stream that is no .jsonl file, by name', () => {
    const text = join(BUILD, 'lane.txt')
    expect(() => parseLaneArgs(['--stream', text])).toThrow(
      `--stream ${text} is no .jsonl file; a lane’s stream has the rows of src/gen3/__snapshots__/`,
    )
  })

  it('refuse an option they do not know', () => {
    expect(() => parseLaneArgs(['--frames'])).toThrow()
  })
})

const SNAPSHOT = readFileSync(
  join(REPO_DIR, 'src', 'gen3', '__snapshots__', 'smogtours-gen9ou-886489.jsonl'),
  'utf8',
)
const REPLAY: unknown = JSON.parse(
  readFileSync(
    join(REPO_DIR, 'test', 'fixtures', 'replays', 'smogtours-gen9ou-886489.json'),
    'utf8',
  ),
)

// The snapshot's first TERA, at log line 471, swapped for a MOVE_TYPE that shows nothing.
const NO_TERA = SNAPSHOT.replace(
  '{"line":471,"op":"tera","side":"far","teraType":1}',
  '{"line":471,"op":"moveType","type":1}',
)

describe('the rows of a lane’s stream', () => {
  it('read a snapshot back to the stream the backend made for its replay', () => {
    const stream = readLaneStream(SNAPSHOT, LANE_FILE)
    const { id, log } = readReplay(REPLAY)
    const built = buildGen3Stream(buildBattleScript(log), { id })
    expect(stream.instructions).toEqual(built.instructions.map(({ instruction }) => instruction))
    expect(laneBytes(stream)).toEqual(built.bytes)
  })

  it('skip the fallback rows and read the edited row', () => {
    const stream = readLaneStream(NO_TERA, LANE_FILE)
    const teras = stream.instructions.filter(({ op }) => op === 'tera')
    expect(teras).toEqual([{ op: 'tera', side: 'near', teraType: 19 }])
    expect(stream.instructions).toContainEqual({ op: 'moveType', type: 1 })
  })

  it("read a single's battle type from a first row that names none, and a double's (#160)", () => {
    const [head = '', ...rows] = SNAPSHOT.split('\n')
    const double = JSON.stringify({ ...(JSON.parse(head) as object), battleType: 'double' })
    expect(readLaneStream(SNAPSHOT, LANE_FILE).battleType).toBe('single')
    expect(readLaneStream([double, ...rows].join('\n'), LANE_FILE).battleType).toBe('double')
  })

  it('read the floor and the HP numbers of the first row (#218, #219)', () => {
    const [head = '', ...rows] = SNAPSHOT.split('\n')
    const marked = { ...(JSON.parse(head) as object), background: 'aqua', hpNumbers: true }
    const stream = readLaneStream([JSON.stringify(marked), ...rows].join('\n'), LANE_FILE)
    expect(decodeStream(laneBytes(stream))).toMatchObject({ background: 'aqua', hpNumbers: true })
  })

  it('refuse a first row without trainers and parties, by the file', () => {
    expect(() => readLaneStream('{"line":1,"op":"intro"}\n', LANE_FILE)).toThrow(
      `${LANE_FILE}: row 0 holds no trainers and parties`,
    )
    expect(() => readLaneStream('', LANE_FILE)).toThrow('row 0 holds no trainers and parties')
  })

  it('refuse a row that is no JSON or holds neither an op nor a fallback, by its number', () => {
    const [head] = SNAPSHOT.split('\n')
    expect(() =>
      readLaneStream(`${String(head)}\n{"line":39,"op":"intro"}\n{oops\n`, LANE_FILE),
    ).toThrow(`${LANE_FILE}: row 2 is no JSON`)
    expect(() => readLaneStream(`${String(head)}\n{"line":39}\n`, LANE_FILE)).toThrow(
      `${LANE_FILE}: row 1 holds neither an op nor a fallback`,
    )
  })
})

describe('a lane read from its file', () => {
  it('takes lane- and the file’s base name as its run’s name, and keeps --scenes', () => {
    const dir = mkdtempSync(join(tmpdir(), 'irv-lane-'))
    try {
      const file = join(dir, '886489-no-tera.jsonl')
      writeFileSync(file, NO_TERA)
      const lane = readLane({ file, scenes: '886489' })
      expect(lane).toMatchObject({ name: 'lane-886489-no-tera', scenes: '886489' })
      expect(lane.stream).toEqual(readLaneStream(NO_TERA, file))
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})

describe('the play of a lane’s stream', () => {
  const lane = { name: 'lane-886489-no-tera', stream: readLaneStream(NO_TERA, LANE_FILE) }
  const named = (name: string) => (name === '886489' ? [replayBytes(REPLAY)] : [])

  it('takes its own scenes without --scenes', () => {
    const play = lanePlay({ ...lane, scenes: undefined }, shot, named)
    expect(play.bytes).toEqual(laneBytes(lane.stream))
    expect(play.scenes).toEqual(play.stream)
    expect(play.stream).toEqual(decodeStream(play.bytes))
  })

  it('takes the scenes of the stream --scenes names, with as many ops', () => {
    const play = lanePlay({ ...lane, scenes: '886489' }, shot, named)
    expect(play.scenes).toEqual(decodeStream(replayBytes(REPLAY)))
    expect(play.stream).toEqual(decodeStream(laneBytes(lane.stream)))
  })

  it('refuses a --scenes stream with another op count, by both names', () => {
    // Without the challenge, the second instruction.
    const instructions = lane.stream.instructions.filter((_, at) => at !== 1)
    const short = { ...lane.stream, instructions }
    const count = String(lane.stream.instructions.length)
    expect(() => lanePlay({ ...lane, stream: short, scenes: '886489' }, shot, named)).toThrow(
      `lane-886489-no-tera holds ${String(short.instructions.length)} ops and 886489 holds ${count}; --scenes takes the scenes of a stream with as many ops`,
    )
  })

  it('refuses a --scenes name that is not one stream, by name', () => {
    const many = () => [handMadeBytes(), handMadeBytes()]
    expect(() => lanePlay({ ...lane, scenes: 'send-outs' }, shot, many)).toThrow(
      '--scenes send-outs names 2 streams; it takes one test replay id or hand-made',
    )
  })
})
