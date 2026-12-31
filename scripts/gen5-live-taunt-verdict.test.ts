import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { frame, WHITE } from './gen5-live-frames-testing.ts'
import type { BaseCtx } from './gen5-live-steps.ts'
import { wordsRound } from './gen5-live-taunt-steps.ts'
import { wordsFault } from './gen5-live-taunt-verdict.ts'

vi.mock('./gen5-page.ts', () => ({ log: () => undefined }))

// Scene: the live run of Taunt's words (#272) frames the line in which the game refuses a move. The
// line stands in the box at the foot of the upper screen; the two refusals of Splash must show
// different words. The frames are stand-ins with white blocks for the letters.
const words = (...at: number[]) =>
  frame(...at.map((x) => ({ x: [x, x + 20] as const, y: [160, 170] as const, colour: WHITE })))

const TAUNT = words(10, 50, 90)
const SCARF = words(30, 70, 120)

describe('wordsFault', () => {
  it('passes two lines of different words', () => {
    expect(wordsFault(TAUNT, SCARF)).toBeUndefined()
  })

  it.each([
    ['the same words', TAUNT, TAUNT, /same words/],
    ['no words on the first', frame(), SCARF, /no words/],
    ['no words on the second', TAUNT, frame(), /no words/],
    ['a missing frame', undefined, SCARF, /no frame/],
  ])('names the fault of %s', (_, first, second, fault) => {
    expect(wordsFault(first, second)).toMatch(fault)
  })
})

describe('wordsRound', () => {
  let frames = ''
  beforeAll(() => {
    frames = mkdtempSync(join(tmpdir(), 'taunt-words-'))
    writeFileSync(join(frames, 'first-refusal-4.png'), TAUNT)
    writeFileSync(join(frames, 'second-refusal-4.png'), SCARF)
  })
  afterAll(() => {
    rmSync(frames, { recursive: true })
  })
  const context = () => ({ frames, seen: new Set<string>(), misses: [] }) as unknown as BaseCtx

  it('meets the scene where the frames of the two refusals differ', () => {
    const ctx = context()
    wordsRound(ctx, ['first', 'second', 'differ'])
    expect([...ctx.seen]).toEqual(['differ'])
  })

  it('misses by name where a refusal left no frame', () => {
    const ctx = context()
    wordsRound(ctx, ['first', 'gone', 'differ'])
    expect(ctx.seen.size).toBe(0)
    expect(ctx.misses).toEqual(['differ: no frame of a refusal'])
  })
})
