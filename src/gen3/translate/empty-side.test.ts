// A move at a side whose Pokémon fainted earlier in the turn (#163, #146): Showdown still names the
// fainted one as the target of Spikes, Future Sight or a charge. The game plays the move's animation
// at the empty place, and MOVE's target may name a position whose battler fainted (rule 4), so the
// stream plays it there too.
import { describe, expect, it } from 'vitest'

import type { BattleScript } from '../../script/events'
import { gen8ScriptOf, NEXT, scriptOf } from '../../script/testing'
import { buildGen3Stream } from '../backend'
import { moveOf } from '../tables/lookup'
import { doublesSceneOf, plain } from '../testing'

/** The stream of `script` from the move at `line` on, without the END, and the fallbacks there. */
function fromMove(script: BattleScript, line: number) {
  const { instructions, fallbacks } = buildGen3Stream(script)
  return {
    steps: instructions
      .filter((placed) => placed.line >= line && placed.instruction.op !== 'end')
      .map(({ instruction }) => plain(instruction)),
    fallbacks: fallbacks.filter((fallback) => fallback.line >= line),
  }
}

/** The MOVE of `name` from one position at another, on the animation turn 0. */
const moveFrom = (user: string, target: string, name: string) => ({
  op: 'move',
  user,
  target,
  move: moveOf(name).number,
  animTurn: 0,
})

describe('a move at a side with no Pokémon out (#146)', () => {
  it("plays Spikes after the foe's Explosion at the far position", () => {
    const script = scriptOf(
      '|move|p2a: Tyranitar|Explosion|p1a: Dugtrio',
      '|-damage|p1a: Dugtrio|40/100',
      '|faint|p2a: Tyranitar',
      '|move|p1a: Dugtrio|Spikes|p2: Tyranitar',
      '|-sidestart|p2: Tyranitar|Spikes',
    )
    expect(fromMove(script, NEXT + 3)).toEqual({
      steps: [
        'Dugtrio used Spikes!',
        moveFrom('near', 'far', 'Spikes'),
        'Spikes were scattered on the ground all around the opposing side!',
      ],
      fallbacks: [],
    })
  })

  it("plays Future Sight after the user's Steel Beam recoil at the near position", () => {
    const script = gen8ScriptOf(
      '|move|p1a: Dugtrio|Steel Beam|p2a: Tyranitar',
      '|-damage|p2a: Tyranitar|73/100',
      '|-damage|p1a: Dugtrio|0 fnt|[from] steelbeam',
      '|faint|p1a: Dugtrio',
      '|move|p2a: Tyranitar|Future Sight|p1: Dugtrio',
      '|-start|p2a: Tyranitar|move: Future Sight',
    )
    expect(fromMove(script, NEXT + 4)).toEqual({
      steps: [
        'The opposing Tyranitar used Future Sight!',
        moveFrom('far', 'near', 'Future Sight'),
        'The opposing Tyranitar foresaw an attack!',
      ],
      fallbacks: [],
    })
  })

  it('plays the charge of a charge at a fainted target', () => {
    const script = scriptOf(
      '|move|p1a: Dugtrio|Explosion|p2a: Tyranitar',
      '|-damage|p2a: Tyranitar|60/100',
      '|faint|p1a: Dugtrio',
      '|move|p2a: Tyranitar|Fly||[still]',
      '|-prepare|p2a: Tyranitar|Fly|p1: Dugtrio',
    )
    const { steps, fallbacks } = fromMove(script, NEXT + 3)
    expect(steps.filter((step) => typeof step === 'string')).toEqual([
      'The opposing Tyranitar used Fly!',
      'The opposing Tyranitar flew up high!',
    ])
    expect(steps.filter((step) => typeof step !== 'string' && step.op === 'move')).toEqual([
      moveFrom('far', 'near', 'Fly'),
    ])
    expect(fallbacks).toEqual([])
  })
})

describe('a move at a fainted target in a double (#146)', () => {
  it('still turns to the partner that is out', () => {
    const scene = doublesSceneOf(
      '|faint|p2b: Zapdos',
      '|move|p1a: Dugtrio|Spikes|p2b: Zapdos',
      '|-sidestart|p2: Tyranitar|Spikes',
    )
    expect(scene).toContainEqual(moveFrom('near', 'far', 'Spikes'))
  })

  it('plays at the place of the target it names once both foes fainted', () => {
    const scene = doublesSceneOf(
      '|faint|p2a: Tyranitar',
      '|faint|p2b: Zapdos',
      '|move|p1a: Dugtrio|Spikes|p2b: Zapdos',
      '|-sidestart|p2: Tyranitar|Spikes',
    )
    expect(scene).toContainEqual(moveFrom('near', 'farRight', 'Spikes'))
  })
})
