import { describe, expect, it } from 'vitest'

import { NEXT } from '../../script/testing'
import { itemOf, moveOf } from '../tables/lookup'
import { gen8SceneOf, gen9SceneOf, popUp, streamOfLog } from '../testing'

const KNOT = itemOf('Destiny Knot').number

// `BattleScript_TryDestinyKnotAttacker` and `BattleScript_TryDestinyKnotTarget`: the item's pop-up
// on the move's user (`BattleScript_ItemPopUp_Attacker`), the held item animation on the holder,
// the line with the one in love as B_DEF, then the hearts on that one (#197).
describe("Destiny Knot's pop-up, animation and hearts", () => {
  it('plays them after the move Attract, the user in love by the target holding the item', () => {
    const lines = [
      '|turn|2',
      '|move|p1a: Dugtrio|Attract|p2a: Tyranitar',
      '|-start|p2a: Tyranitar|Attract',
      '|-start|p1a: Dugtrio|Attract|[from] item: Destiny Knot|[of] p2a: Tyranitar',
    ]
    expect(gen9SceneOf(...lines).steps).toEqual([
      'Dugtrio used Attract!',
      { op: 'move', user: 'near', target: 'far', move: moveOf('Attract').number, animTurn: 0 },
      'The opposing Tyranitar fell in love!',
      { op: 'itemPopUp', side: 'near', item: KNOT, flush: true },
      { op: 'anim', side: 'far', anim: 'heldItemEffect' },
      'Dugtrio fell in love because of the Destiny Knot!',
      { op: 'anim', side: 'near', anim: 'infatuation' },
    ])
    expect(streamOfLog(...lines).fallbacks.filter(({ line }) => line >= NEXT)).toEqual([])
  })

  it("plays them on the holder after Cute Charm's line", () => {
    const scene = gen9SceneOf(
      '|move|p1a: Dugtrio|Tackle|p2a: Tyranitar',
      '|-damage|p2a: Tyranitar|80/100',
      '|-start|p1a: Dugtrio|Attract|[from] ability: Cute Charm|[of] p2a: Tyranitar',
      '|-start|p2a: Tyranitar|Attract|[from] item: Destiny Knot|[of] p1a: Dugtrio',
    ).steps
    expect(scene.slice(-8)).toEqual([
      popUp('far', 'Cute Charm', true),
      { op: 'anim', side: 'near', anim: 'infatuation' },
      'Dugtrio fell in love!',
      popUp('far', 'Cute Charm', false),
      { op: 'itemPopUp', side: 'near', item: KNOT, flush: true },
      { op: 'anim', side: 'near', anim: 'heldItemEffect' },
      'The opposing Tyranitar fell in love because of the Destiny Knot!',
      { op: 'anim', side: 'far', anim: 'infatuation' },
    ])
  })
})

// `BattleScript_EffectInfatuateSide` (G-Max Cuddle): the hearts on each foe, then its line.
describe("G-Max Cuddle's hearts", () => {
  it('plays them before the line of each Pokémon it makes fall in love', () => {
    const scene = gen8SceneOf(
      '|-start|p1a: Dugtrio|Dynamax|Gmax',
      '|move|p1a: Dugtrio|G-Max Cuddle|p2a: Tyranitar',
      '|-damage|p2a: Tyranitar|60/100',
      '|-start|p2a: Tyranitar|Attract',
    ).steps
    expect(scene.slice(-3)).toEqual([
      { op: 'hp', side: 'far', hp: 60 },
      { op: 'anim', side: 'far', anim: 'infatuation' },
      'The opposing Tyranitar fell in love!',
    ])
  })
})
