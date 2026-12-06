// The terrains as the game says them (#131), on Gen 7 logs: a Surge ability's
// pop-up holds its terrain's line (`BattleScript_ElectricSurgeActivates`), a terrain's move says
// it after its animation, and a terrain's end says its own line (`BattleScript_TerrainEnds`). The
// terrain's background (`B_TERRAIN_BG_CHANGE`) needs a state the stream lacks (plan D2).
import { describe, expect, it } from 'vitest'

import { NEXT } from '../../script/testing'
import { mechanicGap } from '../fallbacks'
import { moveOf } from '../tables/lookup'
import { gen7SceneOf, gen9SceneOf, pause, popUp } from '../testing'
import { terrainText } from '../text/phrases-field'
import { ownPhrase } from '../text/template'

const KOKO_IN = '|switch|p1a: Tapu Koko|Tapu Koko|100/100'
const electricSurge =
  '|-fieldstart|move: Electric Terrain|[from] ability: Electric Surge|[of] p1a: Tapu Koko'

/** The steps of one log line. */
const stepsAt = (scene: ReturnType<typeof gen7SceneOf>, line: number) =>
  scene.steps.filter((_, i) => scene.lines[i] === line)

describe('a terrain an ability starts (#131)', () => {
  it('says the terrain inside the pop-up and lists its background as a mechanic gap', () => {
    const scene = gen7SceneOf(KOKO_IN, electricSurge)
    expect(scene.steps).toEqual([
      pause('short', 1),
      popUp('near', 'Electric Surge', true),
      'An electric current ran across the battlefield!',
      popUp('near', 'Electric Surge', false),
    ])
    expect(scene.fallbacks).toEqual([
      { line: NEXT + 1, ...mechanicGap('Electric Terrain', 'start') },
    ])
  })

  it.each([
    ['Misty', 'Mist swirled around the battlefield!'],
    ['Grassy', 'Grass grew to cover the battlefield!'],
    ['Psychic', 'The battlefield got weird!'],
  ])('says the line of %s Surge', (terrain, text) => {
    const scene = gen7SceneOf(
      KOKO_IN,
      `|-fieldstart|move: ${terrain} Terrain|[from] ability: ${terrain} Surge|[of] p1a: Tapu Koko`,
    )
    expect(scene.steps).toEqual([
      pause('short', 1),
      popUp('near', `${terrain} Surge`, true),
      text,
      popUp('near', `${terrain} Surge`, false),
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
      pause('short', 1),
      popUp('far', 'Misty Surge', true),
      'Mist swirled around the battlefield!',
      popUp('far', 'Misty Surge', false),
    ])
    const said = scene.steps.filter((step) => typeof step === 'string')
    expect(said.filter((text) => text.includes('disappeared'))).toEqual([])
  })
})

describe('a terrain its move starts (#131)', () => {
  it("says the terrain after the move's animation", () => {
    const scene = gen7SceneOf(
      KOKO_IN,
      '|move|p1a: Tapu Koko|Electric Terrain|p1a: Tapu Koko',
      '|-fieldstart|move: Electric Terrain',
    )
    expect(scene.steps).toEqual([
      'Tapu Koko used Electric Terrain!',
      {
        op: 'move',
        user: 'near',
        target: 'near',
        move: moveOf('Electric Terrain').number,
        animTurn: 0,
      },
      'An electric current ran across the battlefield!',
    ])
    expect(scene.fallbacks).toEqual([
      { line: NEXT + 2, ...mechanicGap('Electric Terrain', 'start') },
    ])
  })
})

describe("a terrain's end (#131)", () => {
  it.each([
    ['move: Electric Terrain', 'The electricity disappeared from the battlefield.'],
    ['Misty Terrain', 'The mist disappeared from the battlefield.'],
    ['move: Grassy Terrain', 'The grass disappeared from the battlefield.'],
    ['move: Psychic Terrain', 'The weirdness disappeared from the battlefield!'],
  ])('says the end of %s', (condition, text) => {
    const scene = gen7SceneOf(KOKO_IN, `|-fieldend|${condition}`)
    expect(scene.steps).toEqual([text])
    expect(scene.fallbacks).toEqual([])
  })
})

// `BattleScript_HadronEngineActivates` says STRINGID_HADRONENGINEACTIVATES inside the pop-up in
// place of the Electric Terrain line (W7-35).
describe('a terrain Hadron Engine starts (#131)', () => {
  it("says Hadron Engine's line inside its pop-up", () => {
    const scene = gen9SceneOf(
      '|switch|p1a: Miraidon|Miraidon|100/100',
      '|-fieldstart|move: Electric Terrain|[from] ability: Hadron Engine|[of] p1a: Miraidon',
    )
    expect(scene.steps.filter((step) => typeof step === 'string').join(' ')).toBe(
      'Miraidon turned the ground into Electric Terrain, energizing its futuristic engine!',
    )
    expect(scene.steps.slice(0, 2)).toEqual([
      pause('short', 1),
      popUp('near', 'Hadron Engine', true),
    ])
    expect(scene.steps.at(-1)).toEqual(popUp('near', 'Hadron Engine', false))
    expect(scene.fallbacks).toEqual([
      { line: NEXT + 1, ...mechanicGap('Electric Terrain', 'start') },
    ])
  })
})

describe('the terrain lines', () => {
  it('fall back to words of our own for a terrain the table lacks', () => {
    expect(terrainText({ name: 'Mystery Terrain' }, 'start')).toEqual(
      ownPhrase('Mystery\u00a0Terrain took effect!', 'Mystery Terrain at its start'),
    )
    expect(terrainText({ name: 'Mystery Terrain' }, 'end')).toEqual(
      ownPhrase('Mystery\u00a0Terrain ended.', 'Mystery Terrain at its end'),
    )
  })
})
