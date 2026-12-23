import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import type { Instruction } from '../src/gen3/stream/instructions.ts'
import { LEADS, streamOf } from '../src/gen3/stream/testing.ts'

import { dynamaxEndScene, dynamaxScene, dynamaxSpriteScene } from './rom-shot-dynamax.ts'
import { SCREEN } from './rom-shot-probes.ts'
import { GIMMICK_SCENES, missingScenes, scenesOf } from './rom-shot-scenes.ts'
import { decodeStream, handMadeStream, replayBytes } from './rom-shot-stream.ts'

const DYNAMAX_SCENES = ['first-dynamax', 'first-dynamax-sprite', 'first-dynamax-end']

// LEADS holds INTRO and both send-outs, so the DYNAMAX is op 5 and the DYNAMAX_END op 9.
const dynamaxing = (side: 'near' | 'far'): readonly Instruction[] => [
  ...LEADS,
  { op: 'flushTextBox' },
  { op: 'print', text: 'Time to Dynamax!' },
  { op: 'dynamax', side },
  { op: 'move', user: side, target: side === 'near' ? 'far' : 'near', move: 888, animTurn: 0 },
  { op: 'turn', number: 2 },
  { op: 'flushTextBox' },
  { op: 'dynamaxEnd', side },
  { op: 'end', outcome: 'tie' },
]

const fixtureStream = (name: string) =>
  decodeStream(
    replayBytes(
      JSON.parse(
        readFileSync(new URL(`../test/fixtures/replays/${name}.json`, import.meta.url), 'utf8'),
      ),
    ),
  )

const scenes = (instructions: readonly Instruction[]) => {
  const stream = streamOf(instructions)
  return [dynamaxScene(stream), dynamaxSpriteScene(stream), dynamaxEndScene(stream)]
}

describe('the first Dynamax and its end, on the screen (#136)', () => {
  it('shoots the frame before the first DYNAMAX and the second frame after it, twice', () => {
    const [box, sprite] = scenes(dynamaxing('near'))
    expect(box?.name).toBe('first-dynamax')
    expect(box?.shots).toEqual([
      { name: 'first-dynamax-before', done: 5, frames: 0 },
      { name: 'first-dynamax', done: 6, frames: 1 },
    ])
    expect(sprite?.name).toBe('first-dynamax-sprite')
    expect(sprite?.shots).toEqual([
      { name: 'first-dynamax-sprite-before', done: 5, frames: 0 },
      { name: 'first-dynamax-sprite', done: 6, frames: 1 },
    ])
  })

  it('shoots the frame before the first DYNAMAX_END and the second frame after it', () => {
    const [, , end] = scenes(dynamaxing('near'))
    expect(end?.name).toBe('first-dynamax-end')
    expect(end?.shots).toEqual([
      { name: 'first-dynamax-end-before', done: 9, frames: 0 },
      { name: 'first-dynamax-end', done: 10, frames: 1 },
    ])
  })

  it("looks at the mark in the healthbox and at the sprite's tint, near or far", () => {
    for (const side of ['near', 'far'] as const) {
      const [box, sprite, end] = scenes(dynamaxing(side))
      expect(box?.check).toEqual({
        probe: 'differs',
        before: 'first-dynamax-before',
        after: 'first-dynamax',
        region: SCREEN.healthbox[side],
      })
      expect(sprite?.check).toEqual({
        probe: 'differs',
        before: 'first-dynamax-sprite-before',
        after: 'first-dynamax-sprite',
        region: SCREEN.mon[side],
      })
      expect(end?.check).toEqual({
        probe: 'differs',
        before: 'first-dynamax-end-before',
        after: 'first-dynamax-end',
        region: SCREEN.mon[side],
      })
    }
  })

  it('takes the first of two DYNAMAX ops and the first of two DYNAMAX_END ops', () => {
    const twice = dynamaxing('near').toSpliced(
      -1,
      0,
      { op: 'dynamax', side: 'far' },
      {
        op: 'dynamaxEnd',
        side: 'far',
      },
    )
    const [box, sprite, end] = scenes(twice)
    expect(box?.shots[0]?.done).toBe(5)
    expect(sprite?.check).toMatchObject({ region: SCREEN.mon.near })
    expect(end?.shots[0]?.done).toBe(9)
    expect(end?.check).toMatchObject({ region: SCREEN.mon.near })
  })

  it('has no scene for a stream without the op, nor for the hand-made stream', () => {
    const none = dynamaxing('near').filter(
      (instruction) => instruction.op !== 'dynamax' && instruction.op !== 'dynamaxEnd',
    )
    expect(scenes(none)).toEqual([undefined, undefined, undefined])
    const started = dynamaxing('far').filter((instruction) => instruction.op !== 'dynamaxEnd')
    expect(scenes(started)[2]).toBe(undefined)
    const stream = handMadeStream()
    expect([dynamaxScene(stream), dynamaxSpriteScene(stream), dynamaxEndScene(stream)]).toEqual([
      undefined,
      undefined,
      undefined,
    ])
  })

  // The PRINT_WAIT before "Time to Dynamax!" (#146) and each MAX_HP (#218) stand before them.
  it("finds 2720945002's near Cradily's Dynamax at op 89 and its end at op 160", () => {
    const stream = fixtureStream('gen8randombattle-2720945002')
    expect(stream.instructions[89]).toEqual({ op: 'dynamax', side: 'near' })
    expect(stream.instructions[160]).toEqual({ op: 'dynamaxEnd', side: 'near' })
    expect(dynamaxScene(stream)?.shots[0]?.done).toBe(89)
    expect(dynamaxScene(stream)?.check).toMatchObject({ region: SCREEN.healthbox.near })
    expect(dynamaxSpriteScene(stream)?.check).toMatchObject({ region: SCREEN.mon.near })
    expect(dynamaxEndScene(stream)?.shots[0]?.done).toBe(160)
    expect(dynamaxEndScene(stream)?.check).toMatchObject({ region: SCREEN.mon.near })
  })

  it('places the three scenes after first-zpower and before the first move', () => {
    const names = scenesOf(streamOf(dynamaxing('far'))).map((scene) => scene.name)
    expect(names.slice(names.indexOf('level'), names.indexOf('first-move') + 1)).toEqual([
      'level',
      ...DYNAMAX_SCENES,
      'first-move',
    ])
    const order = missingScenes(streamOf([{ op: 'end', outcome: 'tie' }]))
    expect(order.slice(order.indexOf('first-zpower') + 1, order.indexOf('first-move'))).toEqual(
      DYNAMAX_SCENES,
    )
    for (const name of DYNAMAX_SCENES) {
      expect(missingScenes(streamOf(dynamaxing('near')))).not.toContain(name)
    }
  })

  it("count among the gimmicks' scenes, which the default runs leave out", () => {
    expect(GIMMICK_SCENES.slice(-3)).toEqual(DYNAMAX_SCENES)
  })
})
