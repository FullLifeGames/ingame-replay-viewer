// The shield of a block by Protect's family (#203): `BattleScript_TargetProtected` pauses short,
// plays `B_ANIM_PROTECTED_ITSELF` on the Pokémon that protects itself, then says the line. The
// effects that block with lines of their own, such as Safeguard, play no shield.
import { describe, expect, it } from 'vitest'

import { doublesSceneOf, pause, plain, sceneOf, shield, streamOfLog } from '../testing'

const EARTHQUAKE = '|move|p1a: Dugtrio|Earthquake|p2a: Tyranitar'

const PROTECTED_LEFT = 'The opposing Tyranitar protected itself!'

/** What a single shows after the line of the move that the block stops. */
const afterMove = (...lines: string[]) =>
  sceneOf(...lines)
    .map(plain)
    .slice(1)

describe('a block by the Protect family', () => {
  it.each([
    'move: Protect',
    'move: Max Guard',
    'move: Wide Guard',
    'move: Quick Guard',
    'move: Mat Block',
    'move: Crafty Shield',
  ])('pauses short, plays the shield on the blocker, then says the line: %s', (effect) => {
    const lines = [EARTHQUAKE, `|-activate|p2a: Tyranitar|${effect}`]

    expect(afterMove(...lines)).toEqual([...shield('far'), PROTECTED_LEFT])
    expect(streamOfLog(...lines).fallbacks).toEqual([])
  })

  it('plays the shield on a near blocker', () => {
    const steps = afterMove(
      '|move|p2a: Tyranitar|Earthquake|p1a: Dugtrio',
      '|-activate|p1a: Dugtrio|move: Protect',
    )

    expect(steps).toEqual([...shield('near'), 'Dugtrio protected itself!'])
  })

  it('plays no shield as Protect is set', () => {
    const scene = sceneOf(
      '|move|p2a: Tyranitar|Protect|p2a: Tyranitar',
      '|-singleturn|p2a: Tyranitar|Protect',
    )

    expect(scene.filter(({ op }) => op === 'anim' || op === 'pause')).toEqual([])
  })

  it.each([
    ['Safeguard', ['The opposing Tyranitar is protected by Safeguard!']],
    [
      'move: Psychic Terrain',
      [pause('short', 0), 'The opposing Tyranitar is protected by the Psychic Terrain!'],
    ],
  ])('plays no shield for a block by %s', (effect, after) => {
    expect(afterMove(EARTHQUAKE, `|-activate|p2a: Tyranitar|${effect}`)).toEqual(after)
  })
})

// Each target not hit keeps its pause, its shield and its line together, in the game's steps
// (`spread-unhit.ts`): the left foe's before the right foe's, both before a type immunity.
describe('a spread move into the Protect family', () => {
  const HIT = '|move|p1a: Dugtrio|Earthquake|p1b: Skarmory|[spread] p1b'
  const DAMAGE = '|-damage|p1b: Skarmory|50/100'
  const PROTECTED_RIGHT = 'The opposing Zapdos protected itself!'

  it('plays a shield before each line, the left foe first, then the move', () => {
    const scene = doublesSceneOf(
      HIT,
      '|-activate|p2b: Zapdos|move: Wide Guard',
      '|-activate|p2a: Tyranitar|move: Protect',
      DAMAGE,
    )

    expect(scene.slice(1, 8)).toEqual([
      ...shield('far'),
      PROTECTED_LEFT,
      ...shield('farRight'),
      PROTECTED_RIGHT,
      expect.objectContaining({ op: 'move' }),
    ])
  })

  it("keeps the shield with its line when the log's order is not the game's", () => {
    const scene = doublesSceneOf(
      HIT,
      '|-immune|p2a: Tyranitar',
      '|-activate|p2b: Zapdos|move: Protect',
      DAMAGE,
    )

    expect(scene.slice(1, 7)).toEqual([
      ...shield('farRight'),
      PROTECTED_RIGHT,
      pause('short', 0),
      "It doesn't affect the opposing Tyranitar…",
      expect.objectContaining({ op: 'move' }),
    ])
  })

  it('plays the shield of a near ally at its right position', () => {
    const scene = doublesSceneOf(
      '|move|p2a: Tyranitar|Rock Slide|p1a: Dugtrio|[spread] p1a',
      '|-activate|p1b: Skarmory|move: Wide Guard',
      '|-damage|p1a: Dugtrio|50/100',
    )

    expect(scene.slice(1, 4)).toEqual([...shield('nearRight'), 'Skarmory protected itself!'])
  })
})
