import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { buildPaths, REPO_DIR } from './rom-paths.ts'
import {
  missingThatFails,
  namesToPlay,
  parseRunArgs,
  parseShotArgs,
  planStreams,
  requiresEveryScene,
} from './rom-shot.ts'
import type { StreamPlan } from './rom-shot.ts'
import { replayFile, withEveryTestReplay } from './rom-shot-replays.ts'
import { readLaneStream } from './rom-shot-lane.ts'
import { PROGRESS_HEADER_PATH, readProgressLayout } from './rom-shot-run.ts'
import { GIMMICK_SCENES, missingScenes } from './rom-shot-scenes.ts'
import { handMadeStream } from './rom-shot-stream.ts'
import { twoTurnStream } from './rom-shot-two-turn.ts'

describe('the arguments of rom:shots', () => {
  it('plays test replay 994052 when it gets no name', () => {
    expect(parseShotArgs([])).toEqual(['994052'])
  })

  it('takes several test replay ids and the hand-made stream, in their order', () => {
    expect(parseShotArgs(['994086', 'hand-made', '994052'])).toEqual([
      '994086',
      'hand-made',
      '994052',
    ])
  })

  it('takes the send-out streams by their name', () => {
    expect(parseShotArgs(['send-outs', 'hand-made'])).toEqual(['send-outs', 'hand-made'])
  })

  it('takes the two-turn stream by its name (#189)', () => {
    expect(parseShotArgs(['two-turn', 'hand-made'])).toEqual(['two-turn', 'hand-made'])
  })

  it('refuses a name that is neither a replay id nor a stream of ours', () => {
    expect(() => parseShotArgs(['gen3ou-994052'])).toThrow(
      '"gen3ou-994052" is neither a test replay id (its digits, such as 994052) nor one of hand-made, send-outs, two-turn, looks, looks-single',
    )
  })

  it('refuses a stream named twice, whose frames would share one folder', () => {
    expect(() => parseShotArgs(['994052', '994052'])).toThrow(
      '"994052" is named twice; each stream writes its frames into its own folder',
    )
  })

  it('refuses an option it does not know', () => {
    expect(() => parseShotArgs(['--frames'])).toThrow()
  })
})

describe('the arguments of rom:shots with a lane’s stream (#128)', () => {
  const file = join(REPO_DIR, 'build', 'rom', 'lane', '886489-no-tera.jsonl')

  it('play the lane’s stream alone when no name is given', () => {
    expect(parseRunArgs(['--stream', file, '--scenes', '886489'])).toEqual({
      names: [],
      lane: { file, scenes: '886489' },
    })
  })

  it('play the named streams beside it, and 994052 without a lane or a name', () => {
    expect(parseRunArgs(['hand-made', '--stream', file]).names).toEqual(['hand-made'])
    expect(parseRunArgs([])).toEqual({ names: ['994052'], lane: undefined })
  })

  it('plays no default replay beside a lane alone, and the names beside a lane with names (#201)', () => {
    const lane = { file, scenes: undefined }
    expect(namesToPlay([], lane)).toEqual([])
    expect(namesToPlay(['two-turn'], lane)).toEqual(['two-turn'])
    expect(namesToPlay([], undefined)).toEqual(['994052'])
  })

  it('refuse a name as the names alone do', () => {
    expect(() => parseRunArgs(['--stream', file, 'gen3ou-994052'])).toThrow(
      '"gen3ou-994052" is neither a test replay id',
    )
  })
})

describe('the file of a test replay', () => {
  const files = ['smogtours-gen3ou-994052.json', 'smogtours-gen3ou-994086.json', 'README.md']

  it('is the fixture whose name ends in the id', () => {
    expect(replayFile('994086', files)).toBe('smogtours-gen3ou-994086.json')
  })

  it('does not match an id that only ends a longer one', () => {
    expect(() => replayFile('94052', files)).toThrow()
  })

  it('is refused when no fixture has the id, with the ids there are', () => {
    expect(() => replayFile('994000', files)).toThrow(
      'no test replay 994000 in test/fixtures/replays/; there are 994052, 994086',
    )
  })
})

describe('the doubles among the test replays (#160)', () => {
  it('stand in their own folder and are named by their id as the singles are', () => {
    expect(replayFile('2715845058')).toBe(join('doubles', 'gen5vgc2013-2715845058.json'))
    expect(replayFile('2630713962')).toBe(join('doubles', 'gen9vgc2026regf-2630713962.json'))
    expect(replayFile('994052')).toBe('smogtours-gen3ou-994052.json')
  })

  it('follow the singles when every test replay plays', () => {
    const ids = withEveryTestReplay([])
    expect(ids.slice(-5)).toEqual([
      '2715845058',
      '1056095123',
      '2724414270',
      '2630713962',
      '2630412269',
    ])
    expect(ids.indexOf('994052')).toBeLessThan(ids.length - 5)
  })
})

describe('every test replay (wasm:run --all, #66)', () => {
  const files = ['gen2ou-2718267553.json', 'smogtours-gen3ou-994052.json', 'README.md']

  it('follows the named streams, our own and then each test replay once, in the order of the files', () => {
    expect(withEveryTestReplay(['hand-made', '994052'], files)).toEqual([
      'hand-made',
      '994052',
      'send-outs',
      'two-turn',
      'looks',
      'looks-single',
      '2718267553',
    ])
  })

  it('plays our own streams first, then each test replay, when none is named (#201)', () => {
    expect(withEveryTestReplay([], files)).toEqual([
      'hand-made',
      'send-outs',
      'two-turn',
      'looks',
      'looks-single',
      '2718267553',
      '994052',
    ])
  })

  it('puts a named stream first and plays it once (#201)', () => {
    expect(withEveryTestReplay(['two-turn'], files)).toEqual([
      'two-turn',
      'hand-made',
      'send-outs',
      'looks',
      'looks-single',
      '2718267553',
      '994052',
    ])
  })

  it('is every test replay in test/fixtures/replays/ when no stream is named', () => {
    const ids = withEveryTestReplay([])
    expect(ids).toContain('994052')
    expect(ids).toContain('995161')
    expect(ids.length).toBeGreaterThanOrEqual(10)
  })
})

describe('the scenes a run must have', () => {
  it('are all of them for the default runs, 994052 and hand-made', () => {
    expect(requiresEveryScene('994052')).toBe(true)
    expect(requiresEveryScene('hand-made')).toBe(true)
  })

  it('are those the stream holds for another test replay', () => {
    expect(requiresEveryScene('994086')).toBe(false)
  })

  it("leave out the gimmicks' scenes for the default runs (#89, #126, #132, #136)", () => {
    expect(missingThatFails('994052', ['first-tera'])).toEqual([])
    const dynamax = ['first-dynamax', 'first-dynamax-sprite', 'first-dynamax-end']
    expect(missingThatFails('hand-made', dynamax)).toEqual([])
    expect(missingThatFails('994052', GIMMICK_SCENES)).toEqual([])
    expect(missingThatFails('hand-made', ['first-tera', 'first-move'])).toEqual(['first-move'])
    expect(missingThatFails('994086', ['first-move'])).toEqual([])
    expect(missingThatFails('hand-made', missingScenes(handMadeStream()))).toEqual([])
  })
})

// planStreams builds every stream through Vite's module runner. The send-out plans took 6.1 s in a
// full check while a second heavy run loaded the machine (#92); the limit is far above twice that.
const PLAN_LIMIT = 60_000

describe('the ops of a plan (#71)', { timeout: PLAN_LIMIT }, () => {
  it("are the stream's ops by name, for the op frame log; the empty slot has none", async () => {
    const layout = readProgressLayout(readFileSync(PROGRESS_HEADER_PATH, 'utf8'))
    const [handMade, empty, version] = await planStreams(['hand-made'], layout)
    expect(empty).toMatchObject({ ops: [] })
    expect(handMade?.ops).toContain('move')
    expect(handMade?.ops[0]).toBe('intro')
    expect(handMade?.ops.at(-1)).toBe('end')
    expect(version?.ops).toEqual(handMade?.ops)
  })

  it('are the two-turn stream’s ops for its plan, which must reach END (#189)', async () => {
    const layout = readProgressLayout(readFileSync(PROGRESS_HEADER_PATH, 'utf8'))
    const [twoTurn] = await planStreams(['two-turn'], layout)
    expect(twoTurn).toMatchObject({ name: 'two-turn', expect: 'finished' })
    expect(twoTurn?.ops).toEqual(twoTurnStream().instructions.map(({ op }) => op))
  })
})

describe.skipIf(!existsSync(buildPaths().tree))(
  'the send-out plans (#66, pinned tree)',
  { timeout: PLAN_LIMIT },
  () => {
    it('are one plan per battle, each to its end, before the two refusals', async () => {
      const layout = readProgressLayout(readFileSync(PROGRESS_HEADER_PATH, 'utf8'))
      const plans = await planStreams(['send-outs'], layout)
      const names = plans.map((plan) => plan.name)
      expect(names.slice(0, 2)).toEqual(['send-outs-1', 'send-outs-2'])
      expect(names.slice(-2)).toEqual(['empty-slot', 'version-17'])
      expect(names.length).toBeGreaterThan(12)
      for (const plan of plans.slice(0, -2)) {
        expect(plan.expect).toBe('finished')
        expect(requiresEveryScene(plan.name)).toBe(false)
      }
    })
  },
)

const SNAPSHOTS = join(REPO_DIR, 'src', 'gen3', '__snapshots__')
const SNAPSHOT_FILE = join(SNAPSHOTS, 'smogtours-gen9ou-886489.jsonl')

// The plans of 886489 and of a lane's stream read from its snapshot, edited by `edit`.
async function lanePlans(scenes: string | undefined, edit = (text: string) => text) {
  const layout = readProgressLayout(readFileSync(PROGRESS_HEADER_PATH, 'utf8'))
  const stream = readLaneStream(edit(readFileSync(SNAPSHOT_FILE, 'utf8')), SNAPSHOT_FILE)
  const plans = await planStreams(['886489'], layout, { name: 'lane-886489', stream, scenes })
  const [named, lane, ...refusals] = plans
  if (named === undefined || lane === undefined) throw new Error('no plan for 886489 or the lane')
  return { named, lane, refusals: refusals.map(({ name }) => name) }
}

const firstTera = (plan: StreamPlan) => plan.scenes.find(({ name }) => name === 'first-tera')

describe('the plan of a lane’s stream (#128)', { timeout: PLAN_LIMIT }, () => {
  it('carries the scenes of the stream --scenes names at their ops, before the refusals', async () => {
    // 886489's first TERA swapped for a MOVE_TYPE, which shows nothing.
    const { named, lane, refusals } = await lanePlans('886489', (text) =>
      text.replace(
        '{"line":471,"op":"tera","side":"far","teraType":1}',
        '{"line":471,"op":"moveType","type":1}',
      ),
    )
    expect(lane.name).toBe('lane-886489')
    expect(refusals).toEqual(['empty-slot', 'version-17'])
    const at = firstTera(named)?.shots[0]?.done ?? -1
    expect(firstTera(lane)).toEqual(firstTera(named))
    expect([named.ops[at], lane.ops[at]]).toEqual(['tera', 'moveType'])
    expect(lane.missing).toEqual(named.missing)
    expect(lane.stream).not.toEqual(named.stream)
  })

  it('carries the file’s own scenes without --scenes', async () => {
    const { named, lane } = await lanePlans(undefined)
    expect(lane.scenes).toEqual(named.scenes)
    expect(lane.stream).toEqual(named.stream)
  })
})
