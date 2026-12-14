// Max Moves as the pinned game plays them (#135, plan D6 and D7), on Gen 8 logs. A Max Move's
// weather plays `B_ANIM_MAX_SET_WEATHER` before its line (`BattleScript_MoveEffectSetWeather`),
// which a weather move's start does not; its stat change and its terrain play as any move's.
// Max Guard is `EFFECT_PROTECT`, so it says Protect's lines.
import { describe, expect, it } from 'vitest'

import { NEXT } from '../../script/testing'
import { moveOf } from '../tables/lookup'
import { gen8SceneOf, restoreBg, shield, terrain } from '../testing'

type Scene = ReturnType<typeof gen8SceneOf>

/** The steps that log line `line` gives. */
const stepsAt = (scene: Scene, line: number) =>
  scene.steps.filter((_, index) => scene.lines[index] === line)

/** Tyranitar's `move` on Dugtrio, its hit, then `after`; the move's line is NEXT + 1. */
const tyranitarHits = (move: string, ...after: string[]) =>
  gen8SceneOf(
    '|turn|5',
    `|move|p2a: Tyranitar|${move}|p1a: Dugtrio`,
    '|-damage|p1a: Dugtrio|50/100',
    ...after,
  )

describe("a Max Move's weather (#135, D6)", () => {
  it('sets the sandstorm Max Rockfall starts, plays it, then says it', () => {
    const scene = tyranitarHits('Max Rockfall', '|-weather|Sandstorm')
    expect(stepsAt(scene, NEXT + 1)).toContainEqual(
      expect.objectContaining({ op: 'move', move: moveOf('Max Rockfall').number }),
    )
    expect(stepsAt(scene, NEXT + 3)).toEqual([
      { op: 'weather', weather: 'sand' },
      { op: 'anim', side: 'near', anim: 'sandstormContinues' },
      'A sandstorm kicked up!',
    ])
  })

  it('sets the sun Max Flare starts, plays it, then says it', () => {
    const scene = tyranitarHits('Max Flare', '|-weather|SunnyDay')
    expect(stepsAt(scene, NEXT + 3)).toEqual([
      { op: 'weather', weather: 'sun' },
      { op: 'anim', side: 'near', anim: 'sunContinues' },
      'The sunlight turned harsh!',
    ])
  })

  // The move's own animation carries the weather it starts.
  it('keeps the Sandstorm move’s weather with no animation', () => {
    const scene = gen8SceneOf(
      '|turn|5',
      '|move|p2a: Tyranitar|Sandstorm|p2a: Tyranitar',
      '|-weather|Sandstorm',
    )
    expect(stepsAt(scene, NEXT + 2)).toEqual([
      { op: 'weather', weather: 'sand' },
      'A sandstorm kicked up!',
    ])
  })

  it('takes the last move of the turn: a weather move after a Max Move plays no animation', () => {
    const scene = gen8SceneOf(
      '|turn|5',
      '|move|p1a: Dugtrio|Max Quake|p2a: Tyranitar',
      '|-damage|p2a: Tyranitar|60/100',
      '|move|p2a: Tyranitar|Sandstorm|p2a: Tyranitar',
      '|-weather|Sandstorm',
    )
    expect(stepsAt(scene, NEXT + 4)).toEqual([
      { op: 'weather', weather: 'sand' },
      'A sandstorm kicked up!',
    ])
  })
})

describe('a Max Move’s other effects (#135)', () => {
  it('says the Max Move’s name and its stat raise after the hit', () => {
    const scene = tyranitarHits('Max Quake', '|-boost|p2a: Tyranitar|spd|1')
    expect(stepsAt(scene, NEXT + 1)[0]).toBe('The opposing Tyranitar used Max Quake!')
    expect(stepsAt(scene, NEXT + 3)).toContain("The opposing Tyranitar's Sp. Def rose!")
  })

  // BattleScript_MoveEffectSetTerrain: the hit sets the terrain, then its line and the fade (#146).
  it('sets Max Overgrowth’s terrain after the hit, says it, then fades the background', () => {
    const scene = tyranitarHits('Max Overgrowth', '|-fieldstart|move: Grassy Terrain')
    expect(stepsAt(scene, NEXT + 3)).toEqual([
      terrain('grassy'),
      'Grass grew to cover the battlefield!',
      restoreBg('far'),
    ])
    expect(scene.fallbacks).toEqual([])
  })
})

// `EFFECT_PROTECT` with PROTECT_MAX_GUARD: `setprotectlike` says STRINGID_PKMNPROTECTEDITSELF2,
// `BattleScript_TargetProtected` says STRINGID_PKMNPROTECTEDITSELF (D7).
describe('Max Guard (#135, D7)', () => {
  const guarded = (guard: string, activation: string) =>
    gen8SceneOf(
      '|turn|3',
      `|move|p2a: Tyranitar|${guard}|p2a: Tyranitar`,
      `|-singleturn|p2a: Tyranitar|${guard}`,
      '|move|p1a: Dugtrio|Max Flare|p2a: Tyranitar',
      `|-activate|p2a: Tyranitar|${activation}`,
    )
  const scene = guarded('Max Guard', 'move: Max Guard')

  it('plays the move it blocks as a move Protect blocks', () => {
    const protect = guarded('Protect', 'move: Protect')
    expect(stepsAt(scene, NEXT + 3)).toEqual(stepsAt(protect, NEXT + 3))
  })

  it('says Protect’s line as it starts', () => {
    expect(stepsAt(scene, NEXT + 2)).toEqual(['The opposing Tyranitar protected itself!'])
  })

  it('says Protect’s line as it blocks a move', () => {
    expect(stepsAt(scene, NEXT + 4)).toEqual([
      ...shield('far'),
      'The opposing Tyranitar protected itself!',
    ])
    expect(scene.fallbacks).toEqual([])
  })
})
