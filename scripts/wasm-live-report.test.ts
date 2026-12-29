import { describe, expect, it } from 'vitest'

import { checkLastFrame, checkScenes, report } from './wasm-live-report.ts'
import type { LiveResult } from './wasm-live-run.ts'

const EVERY = { moves: 9, switches: 2, forced: 1, teras: 1, bag: 1, locked: 1, refused: 1 }

const result = (scenes: LiveResult['scenes']): LiveResult => ({
  menus: 12,
  turns: 9,
  choices: [],
  scenes,
  parties: { menus: 12, compared: 144, faintedStatuses: 3, positions: 48 },
  winner: 'p1',
  outcome: 'nearWon',
  finishedAt: 4000,
})

describe('the module’s run over its scenes (#230)', () => {
  it('passes a battle that held each scene, and prints no missing one', () => {
    expect(() => {
      checkScenes('near', EVERY)
    }).not.toThrow()
    expect(report(result(EVERY)).join('\n')).not.toContain('NOT IN THIS BATTLE')
  })

  // Scene: the run of Revival Blessing counts its revivals; the other two runs hold no Pawmot.
  it('fails the revival’s run without a revival', () => {
    expect(() => {
      checkScenes('revive', { ...EVERY, revived: 0 })
    }).toThrow('revive: the battle held no revived')
    expect(() => {
      checkScenes('revive', { ...EVERY, revived: 1 })
    }).not.toThrow()
  })

  // Scene: a free seed, whose battle may bring no refusal and no Tera.
  it('fails by name on a scene the battle did not hold, for any seed', () => {
    const scenes = { ...EVERY, teras: 0, refused: 0 }
    expect(report(result(scenes))).toContain('NOT IN THIS BATTLE: teras, refused')
    expect(() => {
      checkScenes('7', scenes)
    }).toThrow('7: the battle held no teras, refused')
  })

  it('says how many positions on the field were compared (#251, #252)', () => {
    expect(report(result(EVERY))).toContain('the 48 positions on the field equal the requests’ too')
  })
})

describe('the picture after the end (#271)', () => {
  const frame = (...pixels: number[]) => ({ width: 2, height: 1, rgb: Uint8Array.from(pixels) })
  const [black, field] = [frame(0, 0, 0, 0, 0, 0), frame(0, 0, 0, 8, 0, 0)]
  const check = (last: typeof black) => () => {
    checkLastFrame('near', new Map([['final', last]]))
  }

  it('fails the run by name where the last frame is of one colour', () => {
    expect(check(black)).toThrow('near: the last frame is of one colour')
    expect(check(field)).not.toThrow()
  })

  it('fails a run that kept no last frame', () => {
    expect(() => {
      checkLastFrame('near', new Map())
    }).toThrow('near: the run kept no last frame')
  })
})
