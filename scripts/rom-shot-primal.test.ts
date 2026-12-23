import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import { WEATHER_TEMPLATES } from '../src/gen3/text/phrases-weather.ts'

import { lookScenes, primalScenes } from './rom-shot-primal.ts'
import { missingScenes, OPTIONAL_SCENES, scenesOf } from './rom-shot-scenes.ts'
import { decodeStream, replayBytes } from './rom-shot-stream.ts'
import { looksBytes } from './wasm-looks-hand.ts'

const REPLAY = decodeStream(
  replayBytes(
    JSON.parse(
      readFileSync(
        new URL(
          '../test/fixtures/replays/doubles/gen7vgc2019ultraseries-1056095123.json',
          import.meta.url,
        ),
        'utf8',
      ),
    ),
  ),
)
const handMade = (name: string) => decodeStream(looksBytes(name) ?? new Uint8Array())

const names = (scenes: readonly { name: string }[]) => scenes.map((scene) => scene.name)
const printed = (stream: typeof REPLAY, done: number) => {
  const op = stream.instructions[done - 1]
  return op?.op === 'print' ? op.text : undefined
}

describe('the scenes of the primal weathers (#227)', () => {
  const scenes = primalScenes(REPLAY)

  it('finds each start, a turn, the end by a switch and the stopped move in 1056095123', () => {
    expect(names(scenes)).toEqual([
      'heavy-rain',
      'harsh-sun',
      'strong-winds',
      'primal-turn',
      'primal-end',
      'move-stopped',
    ])
  })

  it.each([
    ['heavy-rain', WEATHER_TEMPLATES.rainPrimalStart],
    ['harsh-sun', WEATHER_TEMPLATES.sunPrimalStart],
    ['strong-winds', WEATHER_TEMPLATES.windsStart],
  ])('%s shoots the line and 60 frames of the animation', (name, line) => {
    const [before, after, said] = scenes.find((scene) => scene.name === name)?.shots ?? []
    expect([before?.frames, after?.frames]).toEqual([0, 60])
    expect(REPLAY.instructions[after?.done ?? -1]?.op).toBe('anim')
    expect(printed(REPLAY, said?.done ?? -1)).toBe(line.render())
  })

  it('shoots the end line of the first primal weather a switch ends', () => {
    const shot = scenes.find((scene) => scene.name === 'primal-end')?.shots[0]
    expect(printed(REPLAY, shot?.done ?? -1)).toBe(WEATHER_TEMPLATES.sunPrimalEnd.render())
  })

  it('shoots the line of a stopped move and of a weakened hit', () => {
    const stopped = scenes.find((scene) => scene.name === 'move-stopped')?.shots[0]
    expect(printed(REPLAY, stopped?.done ?? -1)).toBe(WEATHER_TEMPLATES.waterEvaporated.render())
    const single = handMade('looks-single')
    const weakened = primalScenes(single).find((scene) => scene.name === 'winds-weakened')
    expect(printed(single, weakened?.shots[0]?.done ?? -1)).toBe(
      WEATHER_TEMPLATES.windsWeakened.render(),
    )
  })
})

describe('the scenes of the looks (#228)', () => {
  it('finds the primal form, Ultra Burst and a Tera form in looks, Power Construct in the single', () => {
    expect(names(lookScenes(handMade('looks')))).toEqual([
      'look-primal',
      'look-ultra-burst',
      'look-tera-forme',
    ])
    expect(names(lookScenes(handMade('looks-single')))).toEqual(['look-power-construct'])
  })

  it('joins them into the scenes of a stream, none of which a default run needs', () => {
    const all = [...primalScenes(REPLAY), ...lookScenes(REPLAY)]
    expect(names(scenesOf(REPLAY))).toEqual(expect.arrayContaining(names(all)))
    expect(OPTIONAL_SCENES).toEqual(expect.arrayContaining(names(all)))
    expect(missingScenes(REPLAY)).toEqual(expect.arrayContaining(['winds-weakened']))
  })
})
