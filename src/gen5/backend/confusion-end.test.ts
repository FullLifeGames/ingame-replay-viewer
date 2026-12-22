import { describe, expect, it } from 'vitest'

import { GEN5_EFFECT_LINES as LINES } from './effect-lines.ts'
import { cmd, constant, NEAR } from './effect-testing.ts'
import { gone, said, singlePlayed, used } from './hit-item-testing.ts'
import { gen5Item } from './names.ts'
import { REPLAY_NUMBERS as NUMBERS } from './replay.fixtures.ts'

// Confusion's end (#225): by its turns, before the Pokémon's move; by a Persim or a Lum Berry; and
// the confusion of a pinch berry that its eater dislikes, which stands before the berry goes.
// Dugtrio is mon ID 40.
const DUGTRIO = NEAR.firstMonId
const CONFUSED = '|-start|p1a: Dugtrio|confusion'
const OVER = '|-end|p1a: Dugtrio|confusion'
const { confusion } = NUMBERS.effects.conditionValues

const curedConfusion = cmd('SC_OP_CURE_MOVE_CONDITION', DUGTRIO, constant('CONDITION_CONFUSION'))
const cureStatus = [
  cmd('SC_OP_CURE_CONDITION', DUGTRIO),
  cmd('SC_SET_GAUGE_STATUS', DUGTRIO, constant('CONDITION_NONE')),
]
const itemSet = (commands: readonly { command: string }[]) =>
  commands.filter(({ command }) => command === 'SC_OP_SET_ITEM')

describe('confusion that ends by its turns', () => {
  it('is cured, with its line, before the move', () => {
    const { commands, unplayed } = singlePlayed([
      CONFUSED,
      '|',
      '|turn|2',
      OVER,
      '|move|p1a: Dugtrio|Slash|p2a: Tyranitar',
    ])
    const end = commands.findIndex(({ command }) => command === 'SC_OP_CURE_MOVE_CONDITION')
    expect(commands.slice(end, end + 2)).toEqual([
      curedConfusion,
      said(LINES.confusionOver, DUGTRIO),
    ])
    expect(unplayed).toEqual([])
  })

  it.each(['|[from] ability: Own Tempo', '|[silent]'])(
    'leaves an end with %s to the list',
    (tag) => {
      const { unplayed } = singlePlayed([CONFUSED, `${OVER}${tag}`])
      expect(unplayed).toEqual([1])
    },
  )
})

describe('confusion that a berry ends', () => {
  it.each(['Persim Berry', 'Lum Berry'])('by a %s: cured, its line, the berry gone', (berry) => {
    const { commands, unplayed } = singlePlayed([
      CONFUSED,
      `|-enditem|p1a: Dugtrio|${berry}|[eat]`,
      OVER,
    ])
    expect(commands.slice(-5)).toEqual([
      used(DUGTRIO),
      curedConfusion,
      said(LINES.itemEndedConfusion, DUGTRIO, gen5Item(berry)),
      ...gone(DUGTRIO, berry),
    ])
    expect(unplayed).toEqual([])
  })

  it('by a Lum Berry with a status: both cures, and the berry gone once, last', () => {
    const { commands, unplayed } = singlePlayed([
      '|-status|p1a: Dugtrio|par',
      CONFUSED,
      '|-enditem|p1a: Dugtrio|Lum Berry|[eat]',
      '|-curestatus|p1a: Dugtrio|par|[msg]',
      OVER,
    ])
    const berry = gen5Item('Lum Berry')
    expect(commands.slice(-8)).toEqual([
      used(DUGTRIO),
      ...cureStatus,
      said(LINES.itemCuredParalysis, DUGTRIO, berry),
      curedConfusion,
      said(LINES.itemEndedConfusion, DUGTRIO, berry),
      ...gone(DUGTRIO, 'Lum Berry'),
    ])
    expect(itemSet(commands)).toHaveLength(1)
    expect(unplayed).toEqual([])
  })
})

// CommonUseForStatus uses a berry that cures one status up after its own cure; only the Lum
// Berry's cure reaches the confusion.
describe('a status berry before confusion ends by its turns', () => {
  it('goes at the cure, before the confusion', () => {
    const { commands, unplayed } = singlePlayed([
      '|-status|p1a: Dugtrio|par',
      CONFUSED,
      '|-enditem|p1a: Dugtrio|Cheri Berry|[eat]',
      '|-curestatus|p1a: Dugtrio|par|[msg]',
      OVER,
    ])
    expect(commands.slice(-8)).toEqual([
      used(DUGTRIO),
      ...cureStatus,
      said(LINES.itemCuredParalysis, DUGTRIO, gen5Item('Cheri Berry')),
      ...gone(DUGTRIO, 'Cheri Berry'),
      curedConfusion,
      said(LINES.confusionOver, DUGTRIO),
    ])
    expect(unplayed).toEqual([])
  })
})

describe('the confusion of a pinch berry that its eater dislikes', () => {
  const PINCH = [
    '|move|p2a: Tyranitar|Waterfall|p1a: Dugtrio',
    '|-damage|p1a: Dugtrio|20/100',
    '|-enditem|p1a: Dugtrio|Figy Berry|[eat]',
    '|-heal|p1a: Dugtrio|32/100|[from] item: Figy Berry',
  ]

  it('stands between the heal’s line and the berry gone', () => {
    const { commands, unplayed } = singlePlayed([...PINCH, CONFUSED])
    const tail = commands.slice(-6)
    expect(tail[0]).toEqual(said(LINES.pinchBerry, DUGTRIO, gen5Item('Figy Berry')))
    expect(tail.slice(1)).toEqual([
      cmd('SC_OP_SET_CONDITION', DUGTRIO, constant('CONDITION_CONFUSION'), confusion),
      cmd('SC_EFFECT_BY_POS', NEAR.pos, NUMBERS.effects.addEffects.CONDITION_CONFUSION ?? 0),
      said(LINES.becameConfused, DUGTRIO),
      ...gone(DUGTRIO, 'Figy Berry'),
    ])
    expect(itemSet(commands)).toHaveLength(1)
    expect(unplayed).toEqual([])
  })

  it('keeps the berry gone at the heal when no confusion follows', () => {
    const { commands } = singlePlayed(PINCH)
    expect(commands.slice(-2)).toEqual(gone(DUGTRIO, 'Figy Berry'))
  })
})
