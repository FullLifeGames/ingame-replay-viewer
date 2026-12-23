// The items that switch their holder out (#131, plan D12): `BattleScript_EjectItemActivates` shows
// the item's pop-up, plays the held item animation, says STRINGID_EJECTBUTTONACTIVATE, removes the
// item and returns the holder to its ball with no line; the replacement then comes in.
import { describe, expect, it } from 'vitest'

import { NEXT } from '../../script/testing'
import { itemOf } from '../tables/lookup'
import { gen7SceneOf, gen9SceneOf } from '../testing'

const TORNADUS_IN = '|switch|p1a: Tornadus|Tornadus, M|100/100'
const HIT = ['|move|p2a: Tyranitar|Crunch|p1a: Tornadus', '|-damage|p1a: Tornadus|44/100']
const GARCHOMP_IN = '|switch|p1a: Garchomp|Garchomp, M|100/100'

/** The steps of one log line. */
const stepsAt = (scene: ReturnType<typeof gen7SceneOf>, line: number) =>
  scene.steps.filter((_, i) => scene.lines[i] === line)

describe.each([
  ['Eject Button', gen7SceneOf],
  ['Eject Pack', gen9SceneOf],
])('%s (#131)', (item, sceneOf) => {
  const ended = NEXT + 3
  const scene = sceneOf(TORNADUS_IN, ...HIT, `|-enditem|p1a: Tornadus|${item}`, GARCHOMP_IN)

  it('shows its pop-up, plays its animation, says its line, then clears the item', () => {
    expect(stepsAt(scene, ended)).toEqual([
      { op: 'itemPopUp', side: 'near', item: itemOf(item).number, flush: true },
      { op: 'anim', side: 'near', anim: 'heldItemEffect' },
      `Tornadus is switched out with the ${item}!`,
      { op: 'item', side: 'near', slot: 1, item: 0 },
    ])
    expect(scene.fallbacks).toEqual([])
  })

  it('sends the replacement in with no come-back line', () => {
    expect(stepsAt(scene, ended + 1)).toEqual([
      { op: 'withdraw', side: 'near' },
      'Go! Garchomp!',
      { op: 'switchIn', side: 'near', slot: 2, hp: 100, status: 'none' },
    ])
  })
})

describe('an Eject Button another move takes (#131)', () => {
  it('says the move took it, and a later switch by choice says its come-back line', () => {
    const scene = gen7SceneOf(
      TORNADUS_IN,
      '|move|p2a: Tyranitar|Knock Off|p1a: Tornadus',
      '|-damage|p1a: Tornadus|60/100',
      '|-enditem|p1a: Tornadus|Eject Button|[from] move: Knock Off|[of] p2a: Tyranitar',
      '|turn|2',
      GARCHOMP_IN,
    )
    expect(stepsAt(scene, NEXT + 3)[0]).toBe(
      "The opposing Tyranitar knocked off Tornadus's Eject Button!",
    )
    expect(stepsAt(scene, NEXT + 5)[0]).toBe('Tornadus, come back!')
  })
})
