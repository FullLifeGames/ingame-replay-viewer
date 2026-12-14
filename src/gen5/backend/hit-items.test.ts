import { describe, expect, it } from 'vitest'

import { GEN5_EFFECT_LINES as LINES } from './effect-lines.ts'
import { cmd, NEAR } from './effect-testing.ts'
import { doublePlayed, gone, NAMES, said, singlePlayed, used } from './hit-item-testing.ts'
import { GEN5_DOUBLES_LINES } from './doubles-lines.ts'
import { GEN5_LINES } from './lines.ts'
import { gen5, gen5Item, gen5Move } from './names.ts'
import { seedsOf, simulated } from './sim-testing.ts'

// What stands beside a hit (#202): a berry that weakens it goes out before its group's HP drops
// (ServerControl_BeforeDamageDisplay), and what its Pokémon endures it by after the group's lines
// (ServerControl_Endure). The log writes both ahead of the `-damage` line. The single's logs come
// from @pkmn/sim; in the double Dugtrio is mon ID 40, Skarmory 41, Tyranitar 10 and Zapdos 11.
const DUGTRIO = NEAR.firstMonId

const sash = (monId: number) => [
  used(monId),
  said(LINES.focusSash, monId, gen5Item('Focus Sash')),
  ...gone(monId, 'Focus Sash'),
]
const sturdy = (monId: number) => [
  cmd('SC_ABILITY_POPUP_IN', monId),
  said(LINES.sturdyEndured, monId),
  cmd('SC_ABILITY_POPUP_OUT', monId),
]
const weakened = (monId: number, berry: string) => [
  used(monId),
  said(LINES.berryWeakened, monId, gen5Item(berry)),
  ...gone(monId, berry),
]
const lost = (monId: number, amount: number) => cmd('SC_OP_SUBTRACT_HP', monId, amount)

type Commands = ReturnType<typeof singlePlayed>['commands']
const names = (commands: Commands) => commands.map(({ command }) => command)
/** The commands from the first look on, without the look and the flash of the hit. */
const afterLook = (commands: Commands) =>
  commands
    .slice(names(commands).indexOf('SC_MOVE_ANIM') + 1)
    .filter(({ command }) => command !== 'SC_DAMAGE_PLURAL')

/** Tyranitar's one hit that would knock Dugtrio out, Dugtrio with `rest`: the log from its move
 * on. */
const struck = (rest: { item?: string; ability?: string }, seed = seedsOf(1)[0]) => {
  const log = simulated({ moves: ['Swords Dance'], rest }, { moves: ['Waterfall'] }, [[1, 1]], seed)
  return log.slice(log.findIndex((line) => line.startsWith('|move|p2a')))
}

describe('a hit that its one target endures', () => {
  it.each([
    ['a Focus Sash, which is used up', { item: 'Focus Sash' }, sash(DUGTRIO)],
    ['Sturdy, in its pop-up', { ability: 'Sturdy' }, sturdy(DUGTRIO)],
  ])('goes out after the HP drop and the lines of the hit: %s', (_, rest, beside) => {
    const { commands, unplayed, lines } = singlePlayed(struck(rest))
    const [drop, strong, ...after] = afterLook(commands)
    expect([drop?.command, strong]).toEqual(['SC_OP_SUBTRACT_HP', said(GEN5_LINES.superEffective)])
    expect(after.slice(0, beside.length)).toEqual(beside)
    expect(unplayed).toEqual([])
    expect(lines.length).toBeGreaterThan(2)
  })

  it('a Focus Band, which stays with its holder', () => {
    const log = seedsOf(60)
      .map((seed) => struck({ item: 'Focus Band' }, seed))
      .find((lines) => lines.some((line) => line.includes('item: Focus Band')))
    if (log === undefined) throw new Error('no seed lets the Focus Band hold')
    const { commands, unplayed } = singlePlayed(log)
    const at = names(commands).indexOf(NAMES.used)
    expect(commands[at - 1]?.command).toBe('SC_MSG_STD')
    expect(commands.slice(at, at + 2)).toEqual([
      used(DUGTRIO),
      said(LINES.focusBand, DUGTRIO, gen5Item('Focus Band')),
    ])
    expect(names(commands)).not.toContain('SC_OP_SET_ITEM')
    expect(unplayed).toEqual([])
  })

  it('Endure, after the line that its user braces itself', () => {
    const log = simulated({ moves: ['Endure'] }, { moves: ['Waterfall'] }, [[1, 1]])
    const { commands, unplayed } = singlePlayed(log)
    expect(commands).toContainEqual(said(LINES.braced, DUGTRIO))
    const at = commands.findIndex((one) => one.message === said(LINES.enduredHit).message)
    expect(commands.slice(at - 1, at + 1)).toEqual([
      said(GEN5_LINES.superEffective),
      said(LINES.enduredHit, DUGTRIO),
    ])
    expect(unplayed).toEqual([])
  })

  it('leaves a Focus Sash that Knock Off takes to its own line', () => {
    const { commands, unplayed } = singlePlayed([
      '|move|p1a: Dugtrio|Knock Off|p2a: Tyranitar',
      '|-damage|p2a: Tyranitar|90/100',
      '|-enditem|p2a: Tyranitar|Focus Sash|[from] move: Knock Off|[of] p1a: Dugtrio',
    ])
    expect(commands.at(-2)).toEqual(said(LINES.knockedOff, 40, 10, gen5Item('Focus Sash')))
    expect(unplayed).toEqual([])
  })

  it('leaves a Focus Sash that goes by a cause ahead of a hit to its own line', () => {
    const { commands } = singlePlayed([
      '|move|p1a: Dugtrio|Knock Off|p2a: Tyranitar',
      '|-enditem|p2a: Tyranitar|Focus Sash|[from] move: Knock Off|[of] p1a: Dugtrio',
      '|-damage|p2a: Tyranitar|90/100',
    ])
    const messages = commands.map(({ message }) => message)
    expect(messages).toContain(said(LINES.knockedOff).message)
    expect(messages).not.toContain(said(LINES.focusSash).message)
  })

  it.each([
    ['a Focus Sash that goes silently', '|-enditem|p2a: Tyranitar|Focus Sash|[silent]'],
    ['a Sturdy that Trace copies', '|-ability|p2a: Tyranitar|Sturdy|[from] ability: Trace'],
  ])('says nothing of %s ahead of a hit', (_, line) => {
    const { commands } = singlePlayed([
      '|move|p1a: Dugtrio|Earthquake|p2a: Tyranitar',
      line,
      '|-damage|p2a: Tyranitar|90/100',
    ])
    const messages = commands.map(({ message }) => message)
    expect(messages).not.toContain(said(LINES.focusSash).message)
    expect(messages).not.toContain(said(LINES.sturdyEndured).message)
  })

  it('is listed where the hit does not play', () => {
    const { commands, unplayed } = singlePlayed([
      '|move|p1a: Dugtrio|Copycat|p1a: Dugtrio',
      '|move|p1a: Dugtrio|Earthquake|p2a: Tyranitar|[from] move: Copycat',
      '|-enditem|p2a: Tyranitar|Focus Sash',
      '|-damage|p2a: Tyranitar|1/100',
    ])
    expect(unplayed).toEqual([1, 2, 3])
    expect(names(commands)).not.toContain(NAMES.used)
  })
})

describe('a spread move that one target endures', () => {
  // Scene: the Sash's line stands between the two hits of the log; the server says it after the HP
  // drops, the flash and the effectiveness and critical lines of both targets.
  it('says it after the lines of all targets', () => {
    const { commands, unplayed, lines } = doublePlayed(
      '|move|p1a: Dugtrio|Rock Slide|p2a: Tyranitar|[spread] p2a,p2b',
      '|-resisted|p2a: Tyranitar',
      '|-supereffective|p2b: Zapdos',
      '|-crit|p2b: Zapdos',
      '|-damage|p2a: Tyranitar|90/100',
      '|-enditem|p2b: Zapdos|Focus Sash',
      '|-damage|p2b: Zapdos|1/100',
    )
    expect(afterLook(commands)).toEqual([
      lost(10, 10),
      lost(11, 99),
      said(GEN5_DOUBLES_LINES.superEffectiveOn1, 11),
      said(GEN5_DOUBLES_LINES.notVeryEffectiveOn1, 10),
      said(GEN5_DOUBLES_LINES.criticalOn, 11),
      ...sash(11),
    ])
    expect(unplayed).toEqual([])
    expect(lines).toContain(5)
  })

  // Scene: Earthquake hits the ally first; ServerControl_DamageListCore ends the allies' list, its
  // endured hits with it, before the foes'.
  it('says an ally’s before the HP drops of the foes', () => {
    const { commands } = doublePlayed(
      '|move|p1a: Dugtrio|Rock Slide|p2a: Tyranitar|[spread] p1b,p2a',
      '|-ability|p1b: Skarmory|Sturdy',
      '|-damage|p1b: Skarmory|1/100',
      '|-damage|p2a: Tyranitar|90/100',
    )
    expect(afterLook(commands)).toEqual([lost(41, 99), ...sturdy(41), lost(10, 10)])
  })
})

describe('a berry that weakens a hit', () => {
  const BERRIES = [...gen5.items].filter(
    (item) => item.isBerry && /weakens|halves/i.test(item.desc),
  )

  it('goes between the look and the HP drop, and is used up', () => {
    const log = simulated(
      { moves: ['Earthquake'] },
      { moves: ['Swords Dance'], rest: { item: 'Shuca Berry' } },
      [[1, 1]],
    )
    const { commands, unplayed } = singlePlayed(log)
    const after = afterLook(commands)
    expect(after.slice(0, 4)).toEqual(weakened(10, 'Shuca Berry'))
    expect(after.slice(4, 6).map(({ command }) => command)).toEqual([
      'SC_OP_SUBTRACT_HP',
      'SC_MSG_STD',
    ])
    expect(unplayed).toEqual([])
  })

  it('is one sequence for every such berry of @pkmn’s Gen 5 data', () => {
    expect(BERRIES).toHaveLength(17)
    for (const { name } of BERRIES) {
      const { commands, unplayed } = singlePlayed([
        '|move|p1a: Dugtrio|Earthquake|p2a: Tyranitar',
        `|-enditem|p2a: Tyranitar|${name}|[eat]`,
        `|-enditem|p2a: Tyranitar|${name}|[weaken]`,
        '|-damage|p2a: Tyranitar|60/100',
      ])
      expect(afterLook(commands)).toEqual([...weakened(10, name), lost(10, 40)])
      expect(unplayed).toEqual([])
    }
  })

  it('goes before the HP drops of both targets in a spread move', () => {
    const { commands, unplayed, lines } = doublePlayed(
      '|move|p1a: Dugtrio|Rock Slide|p2a: Tyranitar|[spread] p2a,p2b',
      '|-supereffective|p2b: Zapdos',
      '|-enditem|p2b: Zapdos|Charti Berry|[eat]',
      '|-enditem|p2b: Zapdos|Charti Berry|[weaken]',
      '|-damage|p2a: Tyranitar|90/100',
      '|-damage|p2b: Zapdos|50/100',
    )
    expect(afterLook(commands)).toEqual([
      ...weakened(11, 'Charti Berry'),
      lost(10, 10),
      lost(11, 50),
      said(GEN5_DOUBLES_LINES.superEffectiveOn1, 11),
    ])
    expect(unplayed).toEqual([])
    expect(lines).toEqual(expect.arrayContaining([2, 3]))
  })
})

// Scene: Draco Meteor with a Dragon Gem into a Haban Berry and a Focus Sash
// (gen5doublesou-2696839620 and gen5vgc2012-2626225822 hold the parts).
it('plays a Gem, a berry and an endured hit of one action in the order of the server', () => {
  const { commands, unplayed, lines } = doublePlayed(
    '|move|p1a: Dugtrio|Rock Slide|p2a: Tyranitar|[spread] p2a,p2b',
    '|-enditem|p1a: Dugtrio|Rock Gem|[from] gem|[move] Rock Slide',
    '|-supereffective|p2b: Zapdos',
    '|-enditem|p2b: Zapdos|Charti Berry|[eat]',
    '|-enditem|p2b: Zapdos|Charti Berry|[weaken]',
    '|-enditem|p2a: Tyranitar|Focus Sash',
    '|-damage|p2a: Tyranitar|1/100',
    '|-damage|p2b: Zapdos|50/100',
  )
  expect(names(commands)).toEqual([
    'SC_MOVE_MSG',
    ...['SC_USE_HELD_ITEM', 'SC_MSG_STD', 'SC_OP_SET_ITEM', 'SC_OP_CONSUME_ITEM'],
    'SC_MOVE_ANIM',
    ...['SC_USE_HELD_ITEM', 'SC_MSG_SET', 'SC_OP_SET_ITEM', 'SC_OP_CONSUME_ITEM'],
    ...['SC_OP_SUBTRACT_HP', 'SC_OP_SUBTRACT_HP', 'SC_DAMAGE_PLURAL', 'SC_MSG_SET'],
    ...['SC_USE_HELD_ITEM', 'SC_MSG_SET', 'SC_OP_SET_ITEM', 'SC_OP_CONSUME_ITEM'],
  ])
  expect(unplayed).toEqual([])
  expect(lines.toSorted((a, b) => a - b)).toEqual([0, 1, 3, 4, 5, 6, 7])
})

// Scene: Bonemerang's first hit leaves its target on 1 HP by a Focus Sash and the second knocks it
// out (gen5vgc2013-2711196331).
describe('a multi-hit', () => {
  const LOG = [
    '|move|p1a: Dugtrio|Bonemerang|p2a: Tyranitar',
    '|-supereffective|p2a: Tyranitar',
    '|-enditem|p2a: Tyranitar|Focus Sash',
    '|-damage|p2a: Tyranitar|1/100',
    '|-supereffective|p2a: Tyranitar',
    '|-damage|p2a: Tyranitar|0 fnt',
    '|faint|p2a: Tyranitar',
    '|-hitcount|p2: Tyranitar|2',
  ]

  it('puts the Focus Sash of its first hit before its second', () => {
    const { commands, unplayed, lines } = singlePlayed(LOG)
    expect(afterLook(commands).slice(0, 6)).toEqual([
      lost(10, 99),
      ...sash(10),
      cmd('SC_MOVE_ANIM', NEAR.pos, 1, gen5Move('Bonemerang'), 0),
    ])
    expect(unplayed).toEqual([])
    expect(lines).toContain(2)
  })

  it('puts a weakening berry between the look of its first hit and the HP drop', () => {
    const { commands, unplayed } = singlePlayed([
      ...LOG.slice(0, 2),
      '|-enditem|p2a: Tyranitar|Shuca Berry|[eat]',
      '|-enditem|p2a: Tyranitar|Shuca Berry|[weaken]',
      '|-damage|p2a: Tyranitar|80/100',
      '|-supereffective|p2a: Tyranitar',
      '|-damage|p2a: Tyranitar|50/100',
      '|-hitcount|p2a: Tyranitar|2',
    ])
    expect(afterLook(commands).slice(0, 5)).toEqual([...weakened(10, 'Shuca Berry'), lost(10, 20)])
    expect(unplayed).toEqual([])
  })

  it('waits whole where an item of its user ends between its hits', () => {
    const { unplayed } = singlePlayed([
      ...LOG.slice(0, 4),
      '|-enditem|p1a: Dugtrio|Focus Sash',
      ...LOG.slice(5),
    ])
    expect(unplayed).toContain(0)
  })
})
