import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import type { Instruction } from '../src/gen3/stream/instructions.ts'
import { streamOf } from '../src/gen3/stream/testing.ts'

import { SCREEN } from './rom-shot-probes.ts'
import { decodeStream, handMadeStream, replayBytes } from './rom-shot-stream.ts'
import { weatherScene } from './rom-shot-weather.ts'

const SAND_STREAM: readonly Instruction[] = [
  { op: 'intro' },
  { op: 'sendOut', side: 'far', slot: 0, hp: 100, status: 'none' },
  { op: 'ability', side: 'far', ability: 45, show: true },
  { op: 'weather', weather: 'sand' },
  { op: 'printWait', wait: 'none' },
  { op: 'print', text: 'A sandstorm kicked up!' },
  { op: 'anim', side: 'near', anim: 'sandstormContinues' },
  { op: 'ability', side: 'far', ability: 45, show: false },
  { op: 'end', outcome: 'tie' },
]

const fixture = (file: string): unknown =>
  JSON.parse(readFileSync(new URL(`../test/fixtures/replays/${file}`, import.meta.url), 'utf8'))

const sceneOf = (instructions: readonly Instruction[]) => weatherScene(streamOf(instructions))

describe('the weather an ability or a Max Move starts, on the screen (#22, #135)', () => {
  it('shoots the weather an ability starts 60 frames into its animation', () => {
    const scene = sceneOf(SAND_STREAM)
    expect(scene?.name).toBe('weather-start')
    expect(scene?.shots).toEqual([
      { name: 'weather-start-before', done: 6, frames: 0 },
      { name: 'weather-start', done: 6, frames: 60 },
    ])
    expect(scene?.check).toEqual({
      probe: 'differs',
      before: 'weather-start-before',
      after: 'weather-start',
      region: SCREEN.sky,
    })
  })

  it('looks at the sky above the far healthbox and left of the far mon', () => {
    expect(SCREEN.sky).toEqual({ x: 0, y: 0, width: 140, height: 14 })
    expect(SCREEN.sky.y + SCREEN.sky.height).toBeLessThanOrEqual(SCREEN.healthbox.far.y)
  })

  it('has no scene for a weather that ends', () => {
    const ended = SAND_STREAM.map((instruction) =>
      instruction.op === 'weather'
        ? { op: 'weather' as const, weather: 'none' as const }
        : instruction,
    )
    expect(sceneOf(ended)).toBe(undefined)
  })

  it('has no scene when another op than a PRINT stands between the weather and the animation', () => {
    const apart = SAND_STREAM.toSpliced(6, 0, { op: 'turn', number: 1 })
    expect(sceneOf(apart)).toBe(undefined)
  })

  it('has no scene for a weather a move starts, before the next upkeep animation', () => {
    // 994052's Rain Dance, gen3 snapshot ops 277-280.
    const rainDance: readonly Instruction[] = [
      ...SAND_STREAM.slice(0, 2),
      { op: 'weather', weather: 'rain' },
      { op: 'print', text: 'It started to rain!' },
      { op: 'print', text: 'Rain continues to fall.' },
      { op: 'anim', side: 'near', anim: 'rainContinues' },
      { op: 'end', outcome: 'tie' },
    ]
    expect(sceneOf(rainDance)).toBe(undefined)
  })

  it('has no scene for a weather with no animation after it', () => {
    expect(sceneOf(SAND_STREAM.filter((instruction) => instruction.op !== 'anim'))).toBe(undefined)
  })

  it("shoots a Max Move's weather, whose animation comes before its line, 60 frames in", () => {
    // BattleScript_MoveEffectSetWeather: B_ANIM_MAX_SET_WEATHER, then the weather's line.
    const maxRockfall: readonly Instruction[] = [
      ...SAND_STREAM.slice(0, 2),
      { op: 'weather', weather: 'sand' },
      { op: 'anim', side: 'near', anim: 'sandstormContinues' },
      { op: 'print', text: 'A sandstorm kicked up!' },
      { op: 'end', outcome: 'tie' },
    ]
    expect(sceneOf(maxRockfall)?.shots).toEqual([
      { name: 'weather-start-before', done: 3, frames: 0 },
      { name: 'weather-start', done: 3, frames: 60 },
    ])
  })

  it('finds the sandstorm of the hand-made stream after both send-outs', () => {
    const { instructions } = handMadeStream()
    const at = weatherScene(handMadeStream())?.shots[0]?.done ?? -1
    expect(instructions[at]).toEqual({ op: 'anim', side: 'near', anim: 'sandstormContinues' })
    expect(instructions.slice(at - 2, at).map((instruction) => instruction.op)).toEqual([
      'weather',
      'print',
    ])
  })

  // The PRINT_WAIT before the line (#146) moved the animation from op 10 to op 11, the pop-up's
  // PAUSE (#228) to 12.
  it('finds the Sand Stream of 994052 after both send-outs, inside its pop-up', () => {
    const stream = decodeStream(replayBytes(fixture('smogtours-gen3ou-994052.json')))
    expect(weatherScene(stream)?.shots[1]).toEqual({
      name: 'weather-start',
      done: 12,
      frames: 60,
    })
    expect(stream.instructions.slice(6, 14).map((instruction) => instruction.op)).toEqual([
      'pause',
      'ability',
      'pause',
      'weather',
      'printWait',
      'print',
      'anim',
      'ability',
    ])
  })

  it("finds Max Rockfall's sandstorm in 2720945002, its animation before its line", () => {
    const stream = decodeStream(replayBytes(fixture('gen8randombattle-2720945002.json')))
    const at = weatherScene(stream)?.shots[1]?.done ?? -1
    expect(stream.instructions.slice(at - 1, at + 2)).toEqual([
      { op: 'weather', weather: 'sand' },
      { op: 'anim', side: 'near', anim: 'sandstormContinues' },
      { op: 'print', text: 'A sandstorm kicked up!' },
    ])
  })
})
