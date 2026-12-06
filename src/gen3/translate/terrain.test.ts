// The terrains as the game says and shows them (#131, #146), on Gen 7 logs. The game sets the
// terrain before it plays anything of it: `TryChangeBattleTerrain` before a Surge's script, and
// `setterrain` before `attackanimation` in `BattleScript_EffectTerrain`. A Surge's pop-up holds its
// terrain's line (`BattleScript_ElectricSurgeActivates`), a terrain's move says it after its
// animation, and each then fades the background to the terrain's (`B_ANIM_RESTORE_BG`). A
// terrain's end clears the terrain, says its line and fades back (`BattleScript_TerrainEnds`).
import { describe, expect, it } from 'vitest'

import { NEXT } from '../../script/testing'
import { moveOf } from '../tables/lookup'
import { gen7SceneOf, gen9SceneOf, pause, popUp, restoreBg, terrain } from '../testing'
import { terrainText } from '../text/phrases-field'
import { ownPhrase } from '../text/template'
import { terrainOf } from './terrain'

const KOKO_IN = '|switch|p1a: Tapu Koko|Tapu Koko|100/100'
const electricSurge =
  '|-fieldstart|move: Electric Terrain|[from] ability: Electric Surge|[of] p1a: Tapu Koko'

/** The steps of one log line. */
const stepsAt = (scene: ReturnType<typeof gen7SceneOf>, line: number) =>
  scene.steps.filter((_, i) => scene.lines[i] === line)

describe('a terrain an ability starts (#131, #146)', () => {
  it('sets the terrain before its PAUSE and pop-up and fades the background in after its line', () => {
    const scene = gen7SceneOf(KOKO_IN, electricSurge)
    expect(scene.steps).toEqual([
      terrain('electric'),
      pause('short', 1),
      popUp('near', 'Electric Surge', true),
      'An electric current ran across the battlefield!',
      restoreBg('near'),
      popUp('near', 'Electric Surge', false),
    ])
    expect(scene.fallbacks).toEqual([])
  })

  it.each([
    ['Misty', 'misty', 'Mist swirled around the battlefield!'],
    ['Grassy', 'grassy', 'Grass grew to cover the battlefield!'],
    ['Psychic', 'psychic', 'The battlefield got weird!'],
  ] as const)('sets, says and shows the terrain of %s Surge', (name, set, text) => {
    const scene = gen7SceneOf(
      KOKO_IN,
      `|-fieldstart|move: ${name} Terrain|[from] ability: ${name} Surge|[of] p1a: Tapu Koko`,
    )
    expect(scene.steps).toEqual([
      terrain(set),
      pause('short', 1),
      popUp('near', `${name} Surge`, true),
      text,
      restoreBg('near'),
      popUp('near', `${name} Surge`, false),
    ])
  })

  it('replaces a terrain with no end line between, as the game sets the new one', () => {
    const scene = gen7SceneOf(
      KOKO_IN,
      electricSurge,
      '|switch|p2a: Tapu Fini|Tapu Fini|100/100',
      '|-fieldstart|move: Misty Terrain|[from] ability: Misty Surge|[of] p2a: Tapu Fini',
    )
    expect(stepsAt(scene, NEXT + 3)).toEqual([
      terrain('misty'),
      pause('short', 1),
      popUp('far', 'Misty Surge', true),
      'Mist swirled around the battlefield!',
      restoreBg('far'),
      popUp('far', 'Misty Surge', false),
    ])
    const said = scene.steps.filter((step) => typeof step === 'string')
    expect(said.filter((text) => text.includes('disappeared'))).toEqual([])
  })
})

describe('a terrain its move starts (#131, #146)', () => {
  it('sets the terrain before its MOVE, says it after the animation, then fades the background', () => {
    const scene = gen7SceneOf(
      KOKO_IN,
      '|move|p1a: Tapu Koko|Electric Terrain|p1a: Tapu Koko',
      '|-fieldstart|move: Electric Terrain',
    )
    expect(scene.steps).toEqual([
      'Tapu Koko used Electric Terrain!',
      terrain('electric'),
      {
        op: 'move',
        user: 'near',
        target: 'near',
        move: moveOf('Electric Terrain').number,
        animTurn: 0,
      },
      'An electric current ran across the battlefield!',
      restoreBg('near'),
    ])
    expect(scene.fallbacks).toEqual([])
  })

  it('lists no background for a terrain, by ability or by move', () => {
    const byMove = gen7SceneOf(
      KOKO_IN,
      '|move|p1a: Tapu Koko|Psychic Terrain|p1a: Tapu Koko',
      '|-fieldstart|move: Psychic Terrain',
    )
    expect([...gen7SceneOf(KOKO_IN, electricSurge).fallbacks, ...byMove.fallbacks]).toEqual([])
  })
})

describe("a terrain's end (#131, #146)", () => {
  it.each([
    ['move: Electric Terrain', 'The electricity disappeared from the battlefield.'],
    ['Misty Terrain', 'The mist disappeared from the battlefield.'],
    ['move: Grassy Terrain', 'The grass disappeared from the battlefield.'],
    ['move: Psychic Terrain', 'The weirdness disappeared from the battlefield!'],
  ])('clears %s, says its end, then fades the background back', (condition, text) => {
    const scene = gen7SceneOf(KOKO_IN, `|-fieldend|${condition}`)
    expect(scene.steps).toEqual([terrain('none'), text, restoreBg('near')])
    expect(scene.fallbacks).toEqual([])
  })
})

// `BattleScript_HadronEngineActivates` says STRINGID_HADRONENGINEACTIVATES inside the pop-up in
// place of the Electric Terrain line (W7-35), and fades the background as the Surges do.
describe('a terrain Hadron Engine starts (#131, #146)', () => {
  it("sets Electric Terrain, says Hadron Engine's line inside its pop-up and fades", () => {
    const scene = gen9SceneOf(
      '|switch|p1a: Miraidon|Miraidon|100/100',
      '|-fieldstart|move: Electric Terrain|[from] ability: Hadron Engine|[of] p1a: Miraidon',
    )
    expect(scene.steps.filter((step) => typeof step === 'string').join(' ')).toBe(
      'Miraidon turned the ground into Electric Terrain, energizing its futuristic engine!',
    )
    expect(scene.steps.slice(0, 3)).toEqual([
      terrain('electric'),
      pause('short', 1),
      popUp('near', 'Hadron Engine', true),
    ])
    expect(scene.steps.slice(-2)).toEqual([
      restoreBg('near'),
      popUp('near', 'Hadron Engine', false),
    ])
    expect(scene.fallbacks).toEqual([])
  })
})

describe('the terrains of the stream (#146)', () => {
  it('names each terrain of @pkmn by the move that sets it, and no other condition', () => {
    expect(terrainOf({ name: 'Electric Terrain' })).toBe('electric')
    expect(terrainOf({ name: 'Grassy Terrain' })).toBe('grassy')
    expect(terrainOf({ name: 'Misty Terrain' })).toBe('misty')
    expect(terrainOf({ name: 'Psychic Terrain' })).toBe('psychic')
    expect(terrainOf({ name: 'Trick Room' })).toBe(undefined)
    expect(terrainOf({ name: 'Mystery Terrain' })).toBe(undefined)
  })
})

describe('the terrain lines', () => {
  it('fall back to words of our own for a terrain the table lacks', () => {
    expect(terrainText({ name: 'Mystery Terrain' }, 'start')).toEqual(
      ownPhrase('Mystery Terrain took effect!', 'Mystery Terrain at its start'),
    )
    expect(terrainText({ name: 'Mystery Terrain' }, 'end')).toEqual(
      ownPhrase('Mystery Terrain ended.', 'Mystery Terrain at its end'),
    )
  })
})
