// The lines the census's rests name (#171), each in the pinned expansion's words and at the place
// its script prints it: Magma Storm's trap, Poltergeist's item before the attack
// (`BattleScript_PoltergeistMessage`), High Jump Kick's crash before the bar
// (`BattleScript_RecoilIfMiss`), Ion Deluge, Smack Down, the terrains' blocks, Imposter's pop-up
// with Transform's animation, and Hadron Engine's and Orichalcum Pulse's pop-ups when their
// terrain or sun is up already.
import { describe, expect, it } from 'vitest'

import { moveOf } from '../tables/lookup'
import { gen7SceneOf, gen8SceneOf, gen9SceneOf, pause, popUp } from '../testing'

const TURN = '|turn|1'

const move = (user: 'near' | 'far', target: 'near' | 'far', name: string) => ({
  op: 'move',
  user,
  target,
  move: moveOf(name).number,
  animTurn: 0,
})

/** The steps of a scene from its line `at` on. */
function stepsFrom(scene: ReturnType<typeof gen7SceneOf>, at: number) {
  return scene.steps.filter((_, index) => (scene.lines[index] ?? 0) >= at)
}

describe('Magma Storm', () => {
  it('traps its target with the game line', () => {
    const scene = gen8SceneOf(TURN, '|-activate|p2a: Tyranitar|move: Magma Storm|[of] p1a: Dugtrio')
    expect(scene.steps).toEqual(['The opposing Tyranitar became trapped by swirling magma!'])
    expect(scene.fallbacks).toEqual([])
  })
})

describe('Poltergeist', () => {
  it('names the item before its animation', () => {
    const scene = gen8SceneOf(
      TURN,
      '|move|p1a: Dugtrio|Poltergeist|p2a: Tyranitar',
      '|-activate|p2a: Tyranitar|move: Poltergeist|Leftovers',
      '|-damage|p2a: Tyranitar|50/100',
    )
    expect(scene.steps.slice(0, 3)).toEqual([
      'Dugtrio used Poltergeist!',
      'The opposing Tyranitar is about to be attacked by its Leftovers!',
      move('near', 'far', 'Poltergeist'),
    ])
    expect(scene.fallbacks).toEqual([])
  })
})

describe("High Jump Kick's crash", () => {
  it('says the crash, then moves the bar', () => {
    const scene = gen7SceneOf(
      TURN,
      '|move|p1a: Dugtrio|High Jump Kick|p2a: Tyranitar|[miss]',
      '|-miss|p1a: Dugtrio|p2a: Tyranitar',
      '|-damage|p1a: Dugtrio|50/100|[from] highjumpkick',
    )
    const crash = stepsFrom(scene, scene.lines.at(-1) ?? 0)
    expect(crash).toEqual([
      'Dugtrio kept going and crashed!',
      expect.objectContaining({ op: 'hp' }),
    ])
    expect(scene.fallbacks).toEqual([])
  })
})

describe("High Jump Kick's crash after a block", () => {
  it('says the crash with no pause, as the script does, after Protect too', () => {
    const scene = gen7SceneOf(
      TURN,
      '|move|p1a: Dugtrio|High Jump Kick|p2a: Tyranitar',
      '|-activate|p2a: Tyranitar|move: Protect',
      '|-damage|p1a: Dugtrio|50/100|[from] highjumpkick',
    )
    const crash = stepsFrom(scene, scene.lines.at(-1) ?? 0)
    expect(crash).toEqual([
      'Dugtrio kept going and crashed!',
      expect.objectContaining({ op: 'hp' }),
    ])
    // The one pause is the shield's, before the block's line.
    expect(scene.steps.filter((step) => typeof step === 'object' && step.op === 'pause')).toEqual([
      pause('short', 0),
    ])
  })
})

describe('Ion Deluge', () => {
  it("says the deluge after Plasma Fists's hit", () => {
    const scene = gen8SceneOf(
      TURN,
      '|move|p1a: Dugtrio|Plasma Fists|p2a: Tyranitar',
      '|-damage|p2a: Tyranitar|50/100',
      '|-fieldactivate|move: Ion Deluge',
    )
    expect(scene.steps.at(-1)).toBe('A deluge of ions showers the battlefield!')
    expect(scene.fallbacks).toEqual([])
  })
})

describe('Smack Down', () => {
  it('says its target fell straight down', () => {
    const scene = gen7SceneOf(TURN, '|-start|p2a: Tyranitar|Smack Down')
    expect(scene.steps).toEqual(['The opposing Tyranitar fell straight down!'])
    expect(scene.fallbacks).toEqual([])
  })
})

describe("the terrains' blocks", () => {
  it.each([
    ['Psychic', 'The opposing Tyranitar is protected by the Psychic Terrain!'],
    ['Misty', 'The opposing Tyranitar surrounds itself with a protective mist!'],
    ['Electric', 'The opposing Tyranitar surrounds itself with electrified terrain!'],
  ])('says the block by %s Terrain in the game words after PAUSE short', (terrain, text) => {
    const scene = gen7SceneOf(TURN, `|-activate|p2a: Tyranitar|move: ${terrain} Terrain`)
    expect(scene.steps).toEqual([pause('short', 0), text])
    expect(scene.fallbacks).toEqual([])
  })

  it('keeps the pause before the line when a move of the other side is blocked', () => {
    const scene = gen7SceneOf(
      TURN,
      '|move|p1a: Dugtrio|Quick Attack|p2a: Tyranitar',
      '|-activate|p2a: Tyranitar|move: Psychic Terrain',
    )
    const block = stepsFrom(scene, scene.lines.at(-1) ?? 0)
    expect(block).toEqual([
      pause('short', 0),
      'The opposing Tyranitar is protected by the Psychic Terrain!',
    ])
  })
})

describe('Imposter', () => {
  it("plays Transform's animation and says the line inside the pop-up", () => {
    const scene = gen9SceneOf(
      '|switch|p1a: Ditto|Ditto|100/100',
      '|-transform|p1a: Ditto|p2a: Tyranitar|[from] ability: Imposter',
    )
    expect(stepsFrom(scene, scene.lines.at(-1) ?? 0)).toEqual([
      popUp('near', 'Imposter', true),
      move('near', 'far', 'Transform'),
      'Ditto transformed into the opposing Tyranitar!',
      popUp('near', 'Imposter', false),
    ])
    expect(scene.fallbacks).toEqual([])
  })
})

describe('an ability whose field state is up already', () => {
  it.each([
    {
      ability: 'Hadron Engine',
      holder: 'Miraidon',
      setUp: '|-fieldstart|move: Electric Terrain',
      text: 'The opposing Miraidon used the Electric Terrain to energize its futuristic engine!',
    },
    {
      ability: 'Orichalcum Pulse',
      holder: 'Koraidon',
      setUp: '|-weather|SunnyDay',
      text: 'The opposing Koraidon basked in the sunlight, sending its ancient pulse into a frenzy!',
    },
  ])('opens the pop-up of $ability after PAUSE short and says its line', (row) => {
    const scene = gen9SceneOf(
      TURN,
      row.setUp,
      `|switch|p2a: ${row.holder}|${row.holder}|100/100`,
      `|-activate|p2a: ${row.holder}|ability: ${row.ability}`,
    )
    expect(stepsFrom(scene, scene.lines.at(-1) ?? 0)).toEqual([
      pause('short', 1),
      popUp('far', row.ability, true),
      row.text,
      popUp('far', row.ability, false),
    ])
    expect(scene.fallbacks.filter(({ kind }) => kind === 'phrase')).toEqual([])
  })
})
