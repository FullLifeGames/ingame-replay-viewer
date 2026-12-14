import { describe, expect, it } from 'vitest'

import { gen5ScriptOf, NEXT } from '../../script/testing.ts'
import type { ServerCommand } from '../server-cmd.ts'
import { GEN5_EFFECT_LINES } from './effect-lines.ts'
import { causeOf } from './fallbacks.ts'
import { GEN5_LINES, lineId } from './lines.ts'
import { writeScript } from './moves.ts'
import { buildGen5Replay } from './replay.ts'
import { REPLAY_NUMBERS as NUMBERS } from './replay.fixtures.ts'

// The invented battle of REPLAY_NUMBERS: Alice's Dugtrio, mon ID 40, against Bob's Tyranitar, mon
// ID 10. Generations 1 to 4 log a multi-hit's count and then its target's faint, Generation 5 the
// faint and then the count (#202). Both play in the order of ServerControl_DamageMultiHit: SC_FAINT
// with no line right after the hit that took the HP (ServerControl_CheckFainted, as the target is
// the multi-hit's), then the effectiveness, the count and the fainted line after the loop.

const LINES = { ...GEN5_LINES, ...GEN5_EFFECT_LINES }
const NAMES = new Map(
  (['superEffective', 'hitCount', 'fainted', 'destinyBondTook', 'airBalloonPopped'] as const).map(
    (name) => [JSON.stringify(lineId(NUMBERS.text, LINES[name])), name],
  ),
)

/** A command in one word and its first argument, a line by its name here. */
const short = ({ command, args, message }: ServerCommand): string => {
  const named = message === undefined ? undefined : NAMES.get(JSON.stringify(message))
  return [named ?? command.replace(/^SC_(OP_)?/, ''), ...args.slice(0, 1)].join(' ')
}

/** What each line after `|turn|1` of the short log writes, by its offset, where it writes; its
 * unplayed fallbacks by event, offset and cause; and the offsets of the lines in the
 * blocks, in their order. */
function played(...lines: string[]) {
  const script = gen5ScriptOf('|turn|1', ...lines)
  const { actions, fallbacks } = writeScript(script, NUMBERS)
  const writes = actions
    .flat()
    .filter(({ line, commands }) => line > NEXT && commands.length > 0)
    .map(({ line, commands }) => [line - NEXT, commands.map(short)])
  const listed = fallbacks.flatMap((one) =>
    one.kind === 'unplayed'
      ? [`${one.event} ${String(one.line - NEXT)}: ${String(causeOf(one))}`]
      : [],
  )
  const { blocks } = buildGen5Replay(script, NUMBERS, 'gen5ou-1')
  const shown = new Set(blocks.flatMap((block) => block.lines.map((line) => line - NEXT)))
  return { writes, listed, shown: [...shown] }
}

const MOVE = '|move|p1a: Dugtrio|Double Kick|p2a: Tyranitar'
const SUPER = '|-supereffective|p2a: Tyranitar'
const FIRST_HIT = [MOVE, SUPER, '|-damage|p2a: Tyranitar|40/100']
const LAST_HIT = [SUPER, '|-damage|p2a: Tyranitar|0 fnt']
const COUNT = '|-hitcount|p2a: Tyranitar|2'
/** Generation 5 names the fainted target with no place. */
const LATE_COUNT = '|-hitcount|p2: Tyranitar|2'
const FAINT = '|faint|p2a: Tyranitar'
const BOND = '|-activate|p2a: Tyranitar|move: Destiny Bond'
const USER_FAINT = '|faint|p1a: Dugtrio'

const HIT = ['MOVE_ANIM 0', 'SUBTRACT_HP 10', 'DAMAGE_PLURAL 1']
const BY_HANDLER = ['ZERO_HP 40', 'FAINT_HP_GAUGE 40', 'fainted 40', 'FAINT 40']

// Scene: Double Kick's second hit knocks Tyranitar out, in the log of each generation.
describe('a multi-hit that knocks its target out', () => {
  const PLAYS = [
    [1, ['MOVE_MSG 40']],
    [3, HIT],
    [5, [...HIT, 'FAINT 10']],
    [7, ['superEffective', 'hitCount 2', 'fainted 10']],
  ]

  it('plays the server’s order where the log puts the faint before the count', () => {
    const { writes, listed, shown } = played(...FIRST_HIT, ...LAST_HIT, FAINT, LATE_COUNT)
    expect(writes).toEqual(PLAYS)
    expect(listed).toEqual([])
    expect(shown).toEqual([1, 3, 5, 6, 7])
  })

  it('plays the same where the log puts the count before the faint', () => {
    const { writes, listed, shown } = played(...FIRST_HIT, ...LAST_HIT, COUNT, FAINT)
    expect(writes).toEqual(PLAYS.map(([at, all]) => [at === 7 ? 6 : at, all]))
    expect(listed).toEqual([])
    expect(shown).toEqual([1, 3, 5, 6, 7])
  })
})

// Scene: Tyranitar readied Destiny Bond, and Double Kick knocks it out. HandlerDestinyBondDamage
// runs among the hit's reactions, so the line that it took its attacker down and the attacker's
// faint go out before the loop ends: the order Generation 5 logs.
describe('a multi-hit that knocks out a Pokémon under Destiny Bond', () => {
  it('faints each Pokémon once where the log puts both faints before the count', () => {
    const { writes, listed, shown } = played(
      ...FIRST_HIT,
      ...LAST_HIT,
      FAINT,
      BOND,
      USER_FAINT,
      LATE_COUNT,
    )
    expect(writes.slice(2)).toEqual([
      [5, [...HIT, 'FAINT 10']],
      [7, ['destinyBondTook 10']],
      [8, BY_HANDLER],
      [9, ['superEffective', 'hitCount 2', 'fainted 10']],
    ])
    expect(listed).toEqual([])
    expect(shown).toEqual([1, 3, 5, 6, 7, 8, 9])
  })

  it('faints each Pokémon once where the log puts the count first', () => {
    const { writes, listed, shown } = played(
      ...FIRST_HIT,
      ...LAST_HIT,
      COUNT,
      BOND,
      FAINT,
      USER_FAINT,
    )
    expect(writes.slice(2)).toEqual([
      [5, [...HIT, 'FAINT 10']],
      [6, ['superEffective', 'hitCount 2', 'fainted 10']],
      [7, ['destinyBondTook 10']],
      [9, BY_HANDLER],
    ])
    expect(listed).toEqual([])
    expect(shown).toEqual([1, 3, 5, 6, 7, 8, 9])
  })
})

// Scene: Generation 5 logs the fainted count's Pokémon with no place, so the faint must be the
// target's, not whoever stands there: here the user's, which the hits never touched.
describe('a faint among the hits that is not the target’s', () => {
  it('waits whole where the user faints before the count', () => {
    const { listed } = played(...FIRST_HIT, USER_FAINT, LATE_COUNT)
    expect(listed).toEqual(
      ['move 1', 'damage 2', 'damage 3', 'hitCount 5'].map((at) => `${at}: several hits`),
    )
  })

  it('waits whole where the user faints after the knock-out, with no Destiny Bond', () => {
    for (const falls of [[USER_FAINT], [FAINT, USER_FAINT], [FAINT, BOND, FAINT]]) {
      const { listed } = played(...FIRST_HIT, ...LAST_HIT, ...falls, LATE_COUNT)
      expect(listed.filter((one) => one.startsWith('move'))).toEqual(['move 1: several hits'])
    }
  })

  it('waits whole where the target’s last logged hit left it HP', () => {
    const { listed } = played(...FIRST_HIT, FAINT, LATE_COUNT)
    expect(listed.filter((one) => one.startsWith('hitCount'))).toEqual(['hitCount 5: several hits'])
  })

  it('waits whole where Destiny Bond takes down another than the user', () => {
    const bond = [FAINT, '|-activate|p1a: Dugtrio|move: Destiny Bond', USER_FAINT, LATE_COUNT]
    const { listed } = played(...FIRST_HIT, ...LAST_HIT, ...bond)
    expect(listed.filter((one) => one.startsWith('move'))).toEqual(['move 1: several hits'])
  })
})

// Scene: the target's own item reacts between two hits. ServerEvent_DamageReaction pops an Air
// Balloon amid a hit's reactions, and ServerControl_CheckItemReaction eats a Sitrus Berry after a
// hit that left its holder HP, both inside the loop.
describe('an item that reacts between the hits', () => {
  const HELD = ['|-damage|p2a: Tyranitar|20/100', LATE_COUNT]
  const POP = '|-enditem|p2a: Tyranitar|Air Balloon'

  it('pops an Air Balloon after the hit that popped it', () => {
    const { writes, listed } = played(...FIRST_HIT, POP, ...HELD)
    expect(writes).toEqual([
      [1, ['MOVE_MSG 40']],
      [3, HIT],
      [4, ['airBalloonPopped 10', 'SET_ITEM 10']],
      [5, HIT],
      [6, ['superEffective', 'hitCount 2']],
    ])
    expect(listed).toEqual([])
  })

  it('pops an Air Balloon before the faint of the hit that popped it', () => {
    const { writes, listed, shown } = played(MOVE, ...LAST_HIT, POP, FAINT, LATE_COUNT)
    expect(writes).toEqual([
      [1, ['MOVE_MSG 40']],
      [3, HIT],
      [4, ['airBalloonPopped 10', 'SET_ITEM 10', 'FAINT 10']],
      [6, ['superEffective', 'hitCount 2', 'fainted 10']],
    ])
    expect(listed).toEqual([])
    expect(shown).toEqual([1, 3, 4, 5, 6])
  })

  it('eats a Sitrus Berry between two hits, and the next hit starts from the healed HP', () => {
    const berry = [
      '|-enditem|p2a: Tyranitar|Sitrus Berry|[eat]',
      '|-heal|p2a: Tyranitar|65/100|[from] item: Sitrus Berry',
    ]
    const { writes, listed } = played(...FIRST_HIT, ...berry, ...HELD)
    expect(writes[2]).toEqual([4, ['USE_HELD_ITEM 10']])
    expect(writes[4]).toEqual([6, HIT])
    expect(listed).toEqual([])
    const last = writeScript(gen5ScriptOf('|turn|1', ...FIRST_HIT, ...berry, ...HELD), NUMBERS)
    const hit = last.actions.flat().find(({ line }) => line === NEXT + 6)?.commands[1]
    expect(hit).toEqual({ command: 'SC_OP_SUBTRACT_HP', args: [10, 45] })
  })

  it('waits whole, by name, where any other event stands between two hits', () => {
    const others = [
      '|-damage|p1a: Dugtrio|84/100|[from] item: Rocky Helmet|[of] p2a: Tyranitar',
      '|-enditem|p1a: Dugtrio|Air Balloon',
      '|-enditem|p1a: Dugtrio|Sitrus Berry|[eat]',
      '|-heal|p2a: Tyranitar|65/100|[from] item: Leftovers',
      '|-enditem|p2a: Tyranitar|Salac Berry|[eat]',
      '|-ability|p2a: Tyranitar|Weak Armor',
    ]
    for (const other of others) {
      const { listed } = played(...FIRST_HIT, other, ...HELD)
      expect(listed, other).toContain('hitCount 6: several hits')
      expect(listed, other).toContain('move 1: several hits')
    }
  })
})
