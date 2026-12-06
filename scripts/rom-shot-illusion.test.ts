import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import type { Instruction } from '../src/gen3/stream/instructions.ts'
import { LEADS, streamOf } from '../src/gen3/stream/testing.ts'

import { missingThatFails } from './rom-shot.ts'
import { illusionScene } from './rom-shot-illusion.ts'
import { monAt } from './rom-shot-places.ts'
import { missingScenes } from './rom-shot-scenes.ts'
import { decodeStream, replayBytes } from './rom-shot-stream.ts'

// LEADS holds INTRO and both send-outs, so the ILLUSION_OFF is op 4.
const disguiseEnding = (side: 'near' | 'far'): readonly Instruction[] => [
  ...LEADS,
  { op: 'hp', side, hp: 40 },
  { op: 'illusionOff', side, slot: 1 },
  { op: 'print', text: "Zoroark's illusion wore off!" },
  { op: 'end', outcome: 'tie' },
]

const fixture = (file: string): unknown =>
  JSON.parse(readFileSync(new URL(`../test/fixtures/replays/${file}`, import.meta.url), 'utf8'))

describe("Illusion's end, on the screen (#146)", () => {
  it('shoots the frame before the first ILLUSION_OFF and the second frame after it', () => {
    const scene = illusionScene(streamOf(disguiseEnding('far')))
    expect(scene?.name).toBe('illusion-off')
    expect(scene?.shots).toEqual([
      { name: 'illusion-off-before', done: 4, frames: 0 },
      { name: 'illusion-off', done: 5, frames: 1 },
    ])
  })

  it("looks at the sprite at the disguise's position, near or far", () => {
    for (const side of ['near', 'far'] as const) {
      const stream = streamOf(disguiseEnding(side))
      expect(illusionScene(stream)?.check).toEqual({
        probe: 'differs',
        before: 'illusion-off-before',
        after: 'illusion-off',
        region: monAt(stream, side),
      })
    }
  })

  it("finds 2719775756's end of the disguise", () => {
    const stream = decodeStream(replayBytes(fixture('gen9randombattle-2719775756.json')))
    const at = stream.instructions.findIndex((instruction) => instruction.op === 'illusionOff')
    expect(at).toBeGreaterThan(0)
    expect(illusionScene(stream)?.shots[0]).toEqual({
      name: 'illusion-off-before',
      done: at,
      frames: 0,
    })
  })

  it('fails no default run that lacks a disguise', () => {
    expect(missingScenes(streamOf(disguiseEnding('near')))).not.toContain('illusion-off')
    expect(missingThatFails('994052', ['illusion-off'])).toEqual([])
    expect(missingThatFails('hand-made', ['illusion-off'])).toEqual([])
  })
})
