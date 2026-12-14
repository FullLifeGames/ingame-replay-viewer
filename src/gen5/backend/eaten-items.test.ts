import { describe, expect, it } from 'vitest'

import { GEN5_EFFECT_LINES as LINES } from './effect-lines.ts'
import { cmd, constant, NEAR } from './effect-testing.ts'
import { doublePlayed, gone, said, singlePlayed, used } from './hit-item-testing.ts'
import { gen5Item } from './names.ts'
import { REPLAY_NUMBERS as NUMBERS } from './replay.fixtures.ts'
import { simulated, writtenFor } from './sim-testing.ts'

// The items that share a handler with a berry that plays already (#202): HandlerOranBerryUse serves
// Berry Juice, CommonPinchBerry the five berries that confuse by taste, and CommonUseForStatus each
// berry that cures one status. Dugtrio is mon ID 40 at position 0.
const DUGTRIO = NEAR.firstMonId
const { recoverEffect } = NUMBERS.flow

describe('an item that restores HP at a pinch', () => {
  it.each([
    ['Oran Berry', '|[eat]', LINES.oranBerry],
    ['Berry Juice', '', LINES.oranBerry],
    ['Figy Berry', '|[eat]', LINES.pinchBerry],
    ['Wiki Berry', '|[eat]', LINES.pinchBerry],
    ['Mago Berry', '|[eat]', LINES.pinchBerry],
    ['Aguav Berry', '|[eat]', LINES.pinchBerry],
    ['Iapapa Berry', '|[eat]', LINES.pinchBerry],
  ])('%s heals with its line and is used up', (name, eaten, line) => {
    const { commands, unplayed } = singlePlayed([
      '|move|p2a: Tyranitar|Waterfall|p1a: Dugtrio',
      '|-damage|p1a: Dugtrio|20/100',
      `|-enditem|p1a: Dugtrio|${name}${eaten}`,
      `|-heal|p1a: Dugtrio|32/100|[from] item: ${name}`,
    ])
    expect(commands.slice(-7)).toEqual([
      used(DUGTRIO),
      cmd('SC_EFFECT_BY_POS', NEAR.pos, recoverEffect),
      cmd('SC_OP_ADD_HP', DUGTRIO, 12),
      cmd('SC_UPDATE_HP_GAUGE', DUGTRIO),
      said(line, DUGTRIO, gen5Item(name)),
      ...gone(DUGTRIO, name),
    ])
    expect(unplayed).toEqual([])
  })

  // Scene: Sturdy leaves the holder on 1 HP and its Berry Juice heals it whole
  // (gen5vgc2012-2642008264).
  it('follows Sturdy in a spread move', () => {
    const { commands, unplayed } = doublePlayed(
      '|move|p1a: Dugtrio|Rock Slide|p2a: Tyranitar|[spread] p2a,p2b',
      '|-ability|p2a: Tyranitar|Sturdy',
      '|-damage|p2a: Tyranitar|1/100',
      '|-damage|p2b: Zapdos|50/100',
      '|-enditem|p2a: Tyranitar|Berry Juice',
      '|-heal|p2a: Tyranitar|100/100|[from] item: Berry Juice',
    )
    const names = commands.map(({ command }) => command)
    expect(names.indexOf('SC_USE_HELD_ITEM')).toBe(names.indexOf('SC_ABILITY_POPUP_OUT') + 1)
    expect(unplayed).toEqual([])
  })

  it('leaves the confusion of a berry its eater dislikes to its own line', () => {
    const { unplayed } = singlePlayed([
      '|move|p2a: Tyranitar|Waterfall|p1a: Dugtrio',
      '|-damage|p1a: Dugtrio|20/100',
      '|-enditem|p1a: Dugtrio|Wiki Berry|[eat]',
      '|-heal|p1a: Dugtrio|32/100|[from] item: Wiki Berry',
      '|-start|p1a: Dugtrio|confusion',
    ])
    expect(unplayed).toEqual([])
  })
})

// Scene: Dugtrio rests and its Chesto Berry wakes it at once (gen5vgc2013-2708711987).
describe('a berry that cures one status', () => {
  it('wakes its holder from Rest: the ops, the line with the berry, and the berry used up', () => {
    const log = simulated(
      { moves: ['Substitute', 'Rest'], rest: { item: 'Chesto Berry' } },
      { moves: ['Swords Dance'] },
      [
        [1, 1],
        [2, 1],
      ],
    )
    expect(writtenFor(log, 'Chesto Berry', '|-curestatus|')).toEqual([
      [used(DUGTRIO)],
      [
        cmd('SC_OP_CURE_CONDITION', DUGTRIO),
        cmd('SC_SET_GAUGE_STATUS', DUGTRIO, constant('CONDITION_NONE')),
        said(LINES.itemWokeUp, DUGTRIO, gen5Item('Chesto Berry')),
        ...gone(DUGTRIO, 'Chesto Berry'),
      ],
    ])
  })

  it.each([
    ['Cheri Berry', 'par', LINES.itemCuredParalysis],
    ['Pecha Berry', 'tox', LINES.itemCuredPoison],
    ['Rawst Berry', 'brn', LINES.itemCuredBurn],
    ['Aspear Berry', 'frz', LINES.itemThawed],
  ])('%s cures its status with its own line', (name, status, line) => {
    const { commands, unplayed } = singlePlayed([
      '|move|p2a: Tyranitar|Tri Attack|p1a: Dugtrio',
      '|-damage|p1a: Dugtrio|50/100',
      `|-status|p1a: Dugtrio|${status}`,
      `|-enditem|p1a: Dugtrio|${name}|[eat]`,
      `|-curestatus|p1a: Dugtrio|${status}|[msg]`,
    ])
    expect(commands).toContainEqual(said(line, DUGTRIO, gen5Item(name)))
    expect(commands.slice(-2)).toEqual(gone(DUGTRIO, name))
    expect(unplayed).toEqual([])
  })
})
