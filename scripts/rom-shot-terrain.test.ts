import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import type { Instruction } from '../src/gen3/stream/instructions.ts'
import { streamOf } from '../src/gen3/stream/testing.ts'

import { missingThatFails } from './rom-shot.ts'
import { SCREEN } from './rom-shot-probes.ts'
import { missingScenes, scenesOf } from './rom-shot-scenes.ts'
import { decodeStream, replayBytes } from './rom-shot-stream.ts'
import { terrainFadeAt, terrainScene, terrainShownAtEnd } from './rom-shot-terrain.ts'

const PSYCHIC_SURGE: readonly Instruction[] = [
  { op: 'intro' },
  { op: 'sendOut', side: 'far', slot: 0, hp: 100, status: 'none' },
  { op: 'sendOut', side: 'near', slot: 0, hp: 100, status: 'none' },
  { op: 'terrain', terrain: 'psychic' },
  { op: 'pause', wait: 'short', lead: 1 },
  { op: 'ability', side: 'far', ability: 227, show: true },
  { op: 'print', text: 'The battlefield got weird!' },
  { op: 'anim', side: 'far', anim: 'restoreBg' },
  { op: 'ability', side: 'far', ability: 227, show: false },
  { op: 'end', outcome: 'tie' },
]

const fixture = (file: string): unknown =>
  JSON.parse(readFileSync(new URL(`../test/fixtures/replays/${file}`, import.meta.url), 'utf8'))

const sceneOf = (instructions: readonly Instruction[]) => terrainScene(streamOf(instructions))

describe('the terrain a move or an ability starts, on the screen (#146)', () => {
  it('compares the frame before the first fade with the frame after it, on the sky', () => {
    const scene = sceneOf(PSYCHIC_SURGE)
    expect(scene?.name).toBe('first-terrain')
    expect(scene?.shots).toEqual([
      { name: 'first-terrain-before', done: 7, frames: 0 },
      { name: 'first-terrain', done: 8, frames: 0 },
    ])
    expect(scene?.check).toEqual({
      probe: 'differs',
      before: 'first-terrain-before',
      after: 'first-terrain',
      region: SCREEN.sky,
    })
  })

  it("has no scene for a terrain's end, whose fade goes back to the battle background", () => {
    const ended = PSYCHIC_SURGE.map((instruction) =>
      instruction.op === 'terrain' ? { ...instruction, terrain: 'none' as const } : instruction,
    )
    expect(sceneOf(ended)).toBe(undefined)
  })

  it('has no scene for a terrain with no fade after it', () => {
    const unfaded = PSYCHIC_SURGE.filter((instruction) => instruction.op !== 'anim')
    expect(sceneOf(unfaded)).toBe(undefined)
  })

  it.each([
    ['smogtours-gen7ou-996209.json', 'electric'],
    ['smogtours-gen7ou-996209.json', 'misty'],
    ['gen7ou-2720097353.json', 'psychic'],
    ['gen8ou-2720868989.json', 'grassy'],
  ] as const)('finds in %s the fade of its first %s terrain', (file, terrain) => {
    const { instructions } = decodeStream(replayBytes(fixture(file)))
    const at = terrainFadeAt(instructions, terrain)
    expect(instructions[at]).toMatchObject({ op: 'anim', anim: 'restoreBg' })
    const set = instructions.slice(0, at).findLast((instruction) => instruction.op === 'terrain')
    expect(set).toEqual({ op: 'terrain', terrain })
  })

  it('shoots the first terrain of 996209, its Electric Terrain', () => {
    const stream = decodeStream(replayBytes(fixture('smogtours-gen7ou-996209.json')))
    const at = terrainFadeAt(stream.instructions, 'electric')
    expect(terrainScene(stream)?.shots[0]).toEqual({
      name: 'first-terrain-before',
      done: at,
      frames: 0,
    })
  })

  // A terrain still up at END keeps its background through the outro, so the field behind the
  // trainer is not the intro's: the trainer probe counts the pixels it shares with the intro's
  // trainer, and the text box must stay as the win frame shows it (996209, 2720868989 and
  // 2724414270 end with one up, #198).
  it("counts the trainer's own pixels when a terrain's background is up at END", () => {
    const won = (instructions: readonly Instruction[], outcome: 'nearWon' | 'farWon') => [
      ...instructions.slice(0, -1),
      { op: 'print', text: 'Alice won the battle!' } as const,
      { op: 'end', outcome } as const,
    ]
    const outro = (instructions: readonly Instruction[], outcome: 'nearWon' | 'farWon') =>
      scenesOf(streamOf(won(instructions, outcome))).find(({ name }) => name === 'outro')?.check
    const ended = [
      ...PSYCHIC_SURGE.slice(0, -1),
      { op: 'terrain', terrain: 'none' } as const,
      { op: 'anim', side: 'far', anim: 'restoreBg' } as const,
      { op: 'end', outcome: 'tie' } as const,
    ]
    const box = { probe: 'same', before: 'win', after: 'outro', region: SCREEN.message }
    const trainer = { probe: 'trainer', before: 'intro', after: 'outro', reach: 16 }
    expect(terrainShownAtEnd(PSYCHIC_SURGE)).toBe(true)
    expect(terrainShownAtEnd(ended)).toBe(false)
    expect(outro(PSYCHIC_SURGE, 'nearWon')).toEqual({
      probe: 'all',
      checks: [
        {
          ...trainer,
          from: { x: 48, y: 48, width: 64, height: 64 },
          to: { x: 48, y: 48, width: 64, height: 64 },
        },
        box,
      ],
    })
    expect(outro(PSYCHIC_SURGE, 'farWon')).toEqual({
      probe: 'all',
      checks: [
        {
          ...trainer,
          from: { x: 144, y: 8, width: 64, height: 64 },
          to: { x: 176, y: 8, width: 64, height: 64 },
        },
        box,
      ],
    })
    expect(outro(ended, 'nearWon')).toMatchObject({
      probe: 'same',
      before: 'intro',
      after: 'outro',
    })
  })

  it('checks the outro as without an intro when a terrain is up and no intro was shot', () => {
    const noIntro = PSYCHIC_SURGE.filter((instruction) => instruction.op !== 'intro')
    const instructions = [
      ...noIntro.slice(0, -1),
      { op: 'print', text: 'Alice won the battle!' } as const,
      { op: 'end', outcome: 'nearWon' } as const,
    ]
    const scene = scenesOf(streamOf(instructions)).find(({ name }) => name === 'outro')
    expect(scene?.check).toMatchObject({ probe: 'differs', before: 'win', kept: SCREEN.message })
  })

  it('fails no default run that lacks a terrain', () => {
    expect(missingScenes(streamOf(PSYCHIC_SURGE))).not.toContain('first-terrain')
    expect(missingScenes(streamOf([{ op: 'end', outcome: 'tie' }]))).toContain('first-terrain')
    expect(missingThatFails('994052', ['first-terrain'])).toEqual([])
    expect(missingThatFails('hand-made', ['first-terrain'])).toEqual([])
  })
})
