// A move at a side whose Pokémon fainted earlier in the turn (#163): Showdown still names the fainted
// one as the target of Spikes, Future Sight or a charge. MOVE names battlers that are out, so the
// stream writes no MOVE: the move's lines print, and the fallbacks name the missing animation.
import { describe, expect, it } from 'vitest'

import type { BattleScript } from '../../script/events'
import { gen8ScriptOf, NEXT, scriptOf } from '../../script/testing'
import { buildGen3Stream } from '../backend'
import { plain } from '../testing'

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

const gap = (line: number, move: string) => ({
  line,
  kind: 'mechanic',
  detail: `the animation of ${move} at a side with no Pokémon out`,
})

describe('a move at a side with no Pokémon out (#163)', () => {
  it("prints Spikes after the foe's Explosion and plays no MOVE", () => {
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
        'Spikes were scattered on the ground all around the opposing side!',
      ],
      fallbacks: [gap(NEXT + 3, 'Spikes')],
    })
  })

  it("prints Future Sight after the user's Steel Beam recoil and plays no MOVE", () => {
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
        'The opposing Tyranitar foresaw an attack!',
      ],
      fallbacks: [gap(NEXT + 4, 'Future Sight')],
    })
  })

  it('says the charge line of a charge at a fainted target and plays no MOVE', () => {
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
    expect(steps.filter((step) => typeof step !== 'string' && step.op === 'move')).toEqual([])
    expect(fallbacks).toEqual([gap(NEXT + 4, 'Fly')])
  })
})
