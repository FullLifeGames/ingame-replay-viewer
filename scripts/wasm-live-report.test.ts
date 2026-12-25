import { describe, expect, it } from 'vitest'

import { checkScenes, report } from './wasm-live-report.ts'
import type { LiveResult } from './wasm-live-run.ts'

const EVERY = { moves: 9, switches: 2, forced: 1, teras: 1, bag: 1, locked: 1, refused: 1 }

const result = (scenes: LiveResult['scenes']): LiveResult => ({
  menus: 12,
  turns: 9,
  choices: [],
  scenes,
  parties: { menus: 12, compared: 144, faintedStatuses: 3, positions: 0 },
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

  // Scene: the module says no position, the dry run says each one (#251).
  it('says whether the positions on the field were compared', () => {
    const module = result(EVERY)
    const dry = { ...module, parties: { ...module.parties, positions: 48 } }
    const unread = 'which Pokémon stands at which position'
    expect(report(module).join('\n')).toContain(unread)
    expect(report(dry).join('\n')).not.toContain(unread)
    expect(report(dry)).toContain('the 48 positions on the field equal the requests’ too')
  })
})
