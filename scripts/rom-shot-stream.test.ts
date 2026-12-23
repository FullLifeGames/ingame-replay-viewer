import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import { buildGen3Stream } from '../src/gen3/backend.ts'
import { challenged } from '../src/gen3/text/phrases-field.ts'
import { buildBattleScript } from '../src/script/build.ts'
import type { Instruction } from '../src/gen3/stream/instructions.ts'
import { readReplay } from '../src/script/replay.ts'
import {
  decodeStream,
  handMadeBytes,
  handMadeStream,
  laneBytes,
  replayBytes,
  UNKNOWN_VERSION,
  withVersion,
} from './rom-shot-stream.ts'

describe('the hand-made stream of the screenshot run', () => {
  it('encodes and decodes back to itself', () => {
    expect(decodeStream(handMadeBytes())).toEqual(handMadeStream())
  })

  it('holds every scene the run checks, and ends with the win line and END', () => {
    const ops = handMadeStream().instructions.map((instruction) => instruction.op)
    for (const op of [
      'intro',
      'sendOut',
      'weather',
      'anim',
      'move',
      'hit',
      'hp',
      'status',
      'withdraw',
      'switchIn',
      'faint',
    ]) {
      expect(ops).toContain(op)
    }
    expect(ops.filter((op) => op === 'sendOut')).toHaveLength(2)
    expect(ops.slice(-2)).toEqual(['print', 'end'])
  })

  it('opens with the intro line of the phrase module (#128)', () => {
    expect(handMadeStream().instructions.slice(0, 2)).toEqual([
      { op: 'intro' },
      { op: 'print', text: challenged('Bob') },
    ])
  })

  it('takes its species and moves from the expansion tables', () => {
    const { parties, instructions } = handMadeStream()
    expect(parties.near[0]?.species).toBe(51)
    expect(instructions.find((instruction) => instruction.op === 'move')).toMatchObject({
      move: 157,
    })
  })

  it('gives a copy with the first unknown version, which the decoder refuses', () => {
    const bytes = handMadeBytes()
    const unknown = withVersion(bytes, UNKNOWN_VERSION)
    expect([UNKNOWN_VERSION, unknown[0], bytes[0]]).toEqual([17, 17, 16])
    expect(() => decodeStream(unknown)).toThrow('stream version 17 is unknown')
  })
})

describe('the stream of a test replay', () => {
  const json: unknown = JSON.parse(
    readFileSync(
      new URL('../test/fixtures/replays/smogtours-gen3ou-994052.json', import.meta.url),
      'utf8',
    ),
  )

  it('is the Gen 3 game backend’s stream of its battle log', () => {
    const { id, log } = readReplay(json)
    expect(replayBytes(json)).toEqual(buildGen3Stream(buildBattleScript(log), { id }).bytes)
    expect(decodeStream(replayBytes(json)).background).toBe('champion')
  })

  it('decodes from the intro to END', () => {
    const ops = decodeStream(replayBytes(json)).instructions.map((instruction) => instruction.op)
    expect(ops[0]).toBe('intro')
    expect(ops.at(-1)).toBe('end')
  })
})

describe('the bytes of a lane’s stream', () => {
  it('are the encoder’s bytes of the stream', () => {
    expect(laneBytes(handMadeStream())).toEqual(handMadeBytes())
  })

  it('refuse an op the stream format lacks, by its place', () => {
    const [intro, ...rest] = handMadeStream().instructions
    // A row a lane wrote by hand, which no type checks.
    const unknown = JSON.parse('{"op":"teleport"}') as Instruction
    const stream = { ...handMadeStream(), instructions: [intro, unknown, ...rest] as Instruction[] }
    expect(() => laneBytes(stream)).toThrow(
      'instruction 1 has op "teleport", which the stream format lacks',
    )
  })
})
