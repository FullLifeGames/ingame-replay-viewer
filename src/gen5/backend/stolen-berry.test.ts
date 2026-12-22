import { describe, expect, it } from 'vitest'

import { GEN5_EFFECT_LINES as LINES } from './effect-lines.ts'
import { cmd, constant, FAR, NEAR } from './effect-testing.ts'
import { said, singlePlayed, used } from './hit-item-testing.ts'
import { gen5Item } from './names.ts'
import { REPLAY_NUMBERS as NUMBERS } from './replay.fixtures.ts'

// Bug Bite and Pluck (#225): the line that the user stole and ate the berry, the target's item to
// none, then, where the berry does something for the user, its use and effect. The user's own item
// stays. Dugtrio is mon ID 40, Tyranitar 10.
const DUGTRIO = NEAR.firstMonId
const TYRANITAR = FAR.firstMonId
const NONE = NUMBERS.pkm.items.ITEM_NONE ?? Number.NaN

const taken = (berry: string) => [
  said(LINES.stoleBerry, DUGTRIO, gen5Item(berry)),
  cmd('SC_OP_SET_ITEM', TYRANITAR, NONE),
]

const bite = (berry: string, hp = '50/100', move = 'Bug Bite') => [
  `|move|p1a: Dugtrio|${move}|p2a: Tyranitar`,
  `|-damage|p2a: Tyranitar|${hp}`,
  `|-enditem|p2a: Tyranitar|${berry}|[from] stealeat|[move] ${move}|[of] p1a: Dugtrio`,
]

/** Dugtrio hurt before it takes the berry. */
const HURT = ['|move|p2a: Tyranitar|Waterfall|p1a: Dugtrio', '|-damage|p1a: Dugtrio|40/100']

const items = (commands: readonly { command: string; args: readonly number[] }[]) =>
  commands.filter(({ command }) => command === 'SC_OP_SET_ITEM' || command === 'SC_OP_CONSUME_ITEM')

describe('a berry that Bug Bite or Pluck takes', () => {
  it.each(['Bug Bite', 'Pluck'])('by %s: a Sitrus Berry heals the user', (move) => {
    const { commands, unplayed } = singlePlayed([
      ...HURT,
      ...bite('Sitrus Berry', '50/100', move),
      '|-heal|p1a: Dugtrio|65/100|[from] item: Sitrus Berry',
    ])
    expect(commands.slice(-7)).toEqual([
      ...taken('Sitrus Berry'),
      used(DUGTRIO),
      cmd('SC_EFFECT_BY_POS', NEAR.pos, NUMBERS.flow.recoverEffect),
      cmd('SC_OP_ADD_HP', DUGTRIO, expect.any(Number) as number),
      cmd('SC_UPDATE_HP_GAUGE', DUGTRIO),
      said(LINES.sitrusBerry, DUGTRIO, gen5Item('Sitrus Berry')),
    ])
    expect(items(commands)).toEqual([cmd('SC_OP_SET_ITEM', TYRANITAR, NONE)])
    expect(unplayed).toEqual([])
  })

  it('takes a berry that does nothing for the user: the line and the item, no use', () => {
    const { commands, unplayed } = singlePlayed(bite('Lum Berry'))
    expect(commands.slice(-2)).toEqual(taken('Lum Berry'))
    expect(commands).not.toContainEqual(used(DUGTRIO))
    expect(unplayed).toEqual([])
  })

  it('cures the user with a Lum Berry and keeps the user’s item', () => {
    const { commands, unplayed } = singlePlayed([
      '|-status|p1a: Dugtrio|par',
      ...bite('Lum Berry'),
      '|-curestatus|p1a: Dugtrio|par|[msg]',
    ])
    expect(commands.slice(-6)).toEqual([
      ...taken('Lum Berry'),
      used(DUGTRIO),
      cmd('SC_OP_CURE_CONDITION', DUGTRIO),
      cmd('SC_SET_GAUGE_STATUS', DUGTRIO, constant('CONDITION_NONE')),
      said(LINES.itemCuredParalysis, DUGTRIO, gen5Item('Lum Berry')),
    ])
    expect(unplayed).toEqual([])
  })

  it('cures the user’s confusion with a Persim Berry', () => {
    const { commands, unplayed } = singlePlayed([
      '|-start|p1a: Dugtrio|confusion',
      ...bite('Persim Berry'),
      '|-end|p1a: Dugtrio|confusion',
    ])
    expect(commands.slice(-5)).toEqual([
      ...taken('Persim Berry'),
      used(DUGTRIO),
      cmd('SC_OP_CURE_MOVE_CONDITION', DUGTRIO, constant('CONDITION_CONFUSION')),
      said(LINES.itemEndedConfusion, DUGTRIO, gen5Item('Persim Berry')),
    ])
    expect(unplayed).toEqual([])
  })

  it('raises the user’s stat with a Salac Berry', () => {
    const { commands, unplayed } = singlePlayed([
      ...bite('Salac Berry'),
      '|-boost|p1a: Dugtrio|spe|1|[from] item: Salac Berry',
    ])
    expect(commands).toContainEqual(used(DUGTRIO))
    expect(commands.at(-1)).toEqual(
      expect.objectContaining({ command: 'SC_MSG_SET', args: expect.any(Array) as number[] }),
    )
    expect(items(commands)).toEqual([cmd('SC_OP_SET_ITEM', TYRANITAR, NONE)])
    expect(unplayed).toEqual([])
  })

  it('takes the berry of a target that faints before its faint', () => {
    const { commands, unplayed } = singlePlayed([
      ...bite('Chesto Berry', '0 fnt'),
      '|faint|p2a: Tyranitar',
    ])
    const stole = commands.findIndex((one) => one.args[1] === gen5Item('Chesto Berry'))
    const faint = commands.findIndex(({ command }) => command === 'SC_FAINT')
    expect(stole).toBeGreaterThan(-1)
    expect(stole).toBeLessThan(faint)
    expect(unplayed).toEqual([])
  })
})
