// The lines of an item that Fling throws and of Red Card, in the game's words and order (#160).
import { describe, expect, it } from 'vitest'

import { NEXT } from '../../script/testing'
import { itemOf } from '../tables/lookup'
import { plain, streamOfLog } from '../testing'

/** What `lines` give: the instructions without the END, and the fallbacks. */
function sceneOf(...lines: string[]) {
  const { instructions, fallbacks } = streamOfLog(...lines)
  return {
    scene: instructions
      .filter(({ line, instruction }) => line >= NEXT && instruction.op !== 'end')
      .map(({ instruction }) => plain(instruction)),
    fallbacks: fallbacks.filter(({ line }) => line >= NEXT),
  }
}

const FLUNG = '|-enditem|p1a: Dugtrio|Leftovers|[from] move: Fling'
const GONE = { op: 'item', side: 'near', slot: 0, item: 0 }

describe("Fling's item", () => {
  // Scene: Dugtrio flings its Leftovers. The log ends the item after the hit; the game names it
  // before the animation (`BattleScript_FlingMessage`).
  it('is named before the animation, and gone where the log has it', () => {
    const { scene, fallbacks } = sceneOf(
      '|move|p1a: Dugtrio|Fling|p2a: Tyranitar',
      '|-damage|p2a: Tyranitar|90/100',
      FLUNG,
    )
    expect(scene.slice(0, 3)).toEqual([
      'Dugtrio used Fling!',
      'Dugtrio flung its Leftovers!',
      expect.objectContaining({ op: 'move' }),
    ])
    expect(scene.at(-1)).toEqual(GONE)
    expect(scene.filter((step) => typeof step === 'string')).toHaveLength(2)
    expect(fallbacks).toEqual([])
  })

  it('is named where the log has it when Fling plays no animation', () => {
    const { scene, fallbacks } = sceneOf(
      '|move|p1a: Dugtrio|Fling|p2a: Tyranitar|[miss]',
      '|-miss|p1a: Dugtrio|p2a: Tyranitar',
      FLUNG,
    )
    expect(scene.slice(-2)).toEqual(['Dugtrio flung its Leftovers!', GONE])
    expect(fallbacks).toEqual([])
  })
})

describe('Red Card', () => {
  // Scene: Dugtrio hits Tyranitar, whose Red Card sends Dugtrio away.
  it('shows its pop-up and plays its animation before its line', () => {
    expect(sceneOf('|-enditem|p2a: Tyranitar|Red Card|[of] p1a: Dugtrio')).toEqual({
      scene: [
        { op: 'itemPopUp', side: 'far', item: itemOf('Red Card').number, flush: true },
        { op: 'anim', side: 'far', anim: 'heldItemEffect' },
        'The opposing Tyranitar held up its Red Card against Dugtrio!',
        { op: 'item', side: 'far', slot: 0, item: 0 },
      ],
      fallbacks: [],
    })
  })
})
