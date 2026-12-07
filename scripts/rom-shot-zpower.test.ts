import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import type { Instruction } from '../src/gen3/stream/instructions.ts'
import { LEADS, streamOf } from '../src/gen3/stream/testing.ts'

import { SCREEN } from './rom-shot-probes.ts'
import { missingScenes, scenesOf } from './rom-shot-scenes.ts'
import { decodeStream, handMadeStream, replayBytes } from './rom-shot-stream.ts'
import { zPowerScene } from './rom-shot-zpower.ts'

// LEADS holds INTRO and both send-outs, so the Z_POWER is op 5.
const gathering = (side: 'near' | 'far'): readonly Instruction[] => [
  ...LEADS,
  { op: 'flushTextBox' },
  { op: 'print', text: 'Kyurem surrounded itself with its Z-Power!' },
  { op: 'zPower', side },
  { op: 'print', text: 'Kyurem unleashes its full-force Z-Move!' },
  { op: 'move', user: side, target: side === 'near' ? 'far' : 'near', move: 89, animTurn: 0 },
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

describe('the first Z-Power activation, on the screen (#132)', () => {
  it('shoots the frame before the first Z_POWER and a frame inside it, on the sky', () => {
    for (const side of ['near', 'far'] as const) {
      expect(zPowerScene(streamOf(gathering(side)))).toEqual({
        name: 'first-zpower',
        shots: [
          { name: 'first-zpower-before', done: 5, frames: 0 },
          { name: 'first-zpower', done: 5, frames: 130 },
        ],
        check: {
          probe: 'differs',
          before: 'first-zpower-before',
          after: 'first-zpower',
          region: SCREEN.sky,
        },
      })
    }
  })

  it('takes the first of two Z_POWER ops', () => {
    const twice = gathering('far').toSpliced(-1, 0, { op: 'zPower', side: 'near' })
    expect(zPowerScene(streamOf(twice))?.shots[0]?.done).toBe(5)
  })

  it('has no scene for a stream without a Z_POWER', () => {
    const none = gathering('near').filter((instruction) => instruction.op !== 'zPower')
    expect(zPowerScene(streamOf(none))).toBe(undefined)
    expect(zPowerScene(handMadeStream())).toBe(undefined)
  })

  // 996209's Z-Power follows eight PAUSEs before pop-ups since #134: op 323 became 331.
  // Teravolt's line before it moved it to 332 in #164. The PRINT_WAITs of #146, before two weather
  // lines and its own Z-Power line, moved it to 335, and Garchomp's from 28 to 29.
  // The TERRAIN and fade ops of its terrains (#146) moved Kyurem's from op 335 to op 351.
  it("finds 996209's near Kyurem at op 351 and 2720097353's near Garchomp at op 29", () => {
    const kyurem = fixtureStream('smogtours-gen7ou-996209')
    expect(kyurem.instructions[351]).toEqual({ op: 'zPower', side: 'near' })
    expect(zPowerScene(kyurem)?.shots[0]?.done).toBe(351)
    const garchomp = fixtureStream('gen7ou-2720097353')
    expect(garchomp.instructions[29]).toEqual({ op: 'zPower', side: 'near' })
    expect(zPowerScene(garchomp)?.shots[0]?.done).toBe(29)
  })

  it('places the scene after the Mega scenes and before the first move', () => {
    const zMove: readonly Instruction[] = [
      ...LEADS,
      { op: 'megaEvolve', side: 'far', species: 906 },
      { op: 'zPower', side: 'near' },
      { op: 'move', user: 'near', target: 'far', move: 89, animTurn: 0 },
      { op: 'end', outcome: 'tie' },
    ]
    const names = scenesOf(streamOf(zMove)).map((scene) => scene.name)
    expect(names.slice(names.indexOf('first-mega'), names.indexOf('first-move') + 1)).toEqual([
      'first-mega',
      'first-mega-sprite',
      'first-zpower',
      'first-move',
    ])
    expect(missingScenes(streamOf(zMove))).not.toContain('first-zpower')
    expect(missingScenes(streamOf(gathering('near').slice(0, 3)))).toContain('first-zpower')
  })
})
