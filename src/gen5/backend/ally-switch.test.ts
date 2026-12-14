import { describe, expect, it } from 'vitest'

import { buildBattleScript } from '../../script/build.ts'
import { DOUBLES_NEXT, doublesScriptOf } from '../../script/testing.ts'
import type { ServerCommand } from '../server-cmd.ts'
import { GEN5_DOUBLES_LINES } from './doubles-lines.ts'
import { lineId } from './lines.ts'
import { writeScript } from './moves.ts'
import { REPLAY_NUMBERS as NUMBERS } from './replay.fixtures.ts'
import { cmd } from './switch-testing.ts'

// Ally Switch (#202): HandlerAllySwitch pushes BTL_HANDLER_SWAP_POKE with the user and its ally, and
// BattleHandler_SwapPoke runs ServerControl_MoveCore (SC_SWAP_POS with the client and the two
// positions, the user's first, and the party's swap) and then puts the handler's line. The
// invented double: Alice's Dugtrio (mon ID 40) and Skarmory (41) in client 3 at positions 1 and 2,
// Bob's Tyranitar (10) and Zapdos (11) in client 2 at positions 0 and 3.

const [NEAR, FAR] = [3, 2]
const [NEAR_LEFT, NEAR_RIGHT, FAR_LEFT, FAR_RIGHT] = [1, 2, 0, 3]
const ANY = expect.any(Number) as number

/** What the writer gives each line after `|turn|1` of the short double, by its offset, and each
 * side's party order after it. */
function written(...lines: string[]) {
  const script = doublesScriptOf('|turn|1', ...lines)
  const { actions, fallbacks, orders } = writeScript(script, NUMBERS)
  const events = actions.flat()
  const line = (offset: number) => DOUBLES_NEXT + 1 + offset
  return {
    fallbacks,
    commands: (offset: number) =>
      events.filter((event) => event.line === line(offset)).flatMap(({ commands }) => commands),
    order: (offset: number) => orders.find((one) => one.line === line(offset)),
  }
}

/** SC_SWAP_POS and the line that names the user and its ally. */
const swap = (client: number, user: number, ally: number, ids: number[]): ServerCommand[] => [
  cmd('SC_SWAP_POS', client, user, ally),
  {
    command: 'SC_MSG_SET',
    message: lineId(NUMBERS.text, GEN5_DOUBLES_LINES.switchedPlaces),
    args: ids,
  },
]

const USE = (ident: string) => `|move|${ident}|Ally Switch|${ident}`
const SWAP = (ident: string, to: number) => `|swap|${ident}|${String(to)}|[from] move: Ally Switch`

// Scene: each of the four Pokémon uses Ally Switch in turn. The game puts SC_SWAP_POS with the
// user's position first, then the line with the user and its ally, and holds the party in the
// swapped order.
describe('Ally Switch by the user at each place', () => {
  it.each([
    ['Alice’s left', 'p1a: Dugtrio', 1, swap(NEAR, NEAR_LEFT, NEAR_RIGHT, [40, 41])],
    ['Alice’s right', 'p1b: Skarmory', 0, swap(NEAR, NEAR_RIGHT, NEAR_LEFT, [41, 40])],
  ])('plays %s swap with its ally', (_, ident, to, commands) => {
    const run = written(USE(ident), SWAP(ident, to))
    expect(run.commands(1)).toEqual(commands)
    expect(run.order(1)).toEqual({ line: DOUBLES_NEXT + 2, near: [41, 40], far: [10, 11] })
    expect(run.fallbacks).toEqual([])
  })

  it.each([
    ['Bob’s left', 'p2a: Tyranitar', 1, swap(FAR, FAR_LEFT, FAR_RIGHT, [10, 11])],
    ['Bob’s right', 'p2b: Zapdos', 0, swap(FAR, FAR_RIGHT, FAR_LEFT, [11, 10])],
  ])('plays %s swap with its ally', (_, ident, to, commands) => {
    const run = written(USE(ident), SWAP(ident, to))
    expect(run.commands(1)).toEqual(commands)
    expect(run.order(1)).toEqual({ line: DOUBLES_NEXT + 2, near: [40, 41], far: [11, 10] })
  })

  it('says the move as any other move first', () => {
    const [message, anim] = written(USE('p1a: Dugtrio'), SWAP('p1a: Dugtrio', 1)).commands(0)
    expect([message?.command, anim?.command]).toEqual(['SC_MOVE_MSG', 'SC_MOVE_ANIM'])
    expect(message?.args[0]).toBe(40)
  })

  it('swaps the party back with a second use', () => {
    const run = written(
      USE('p1a: Dugtrio'),
      SWAP('p1a: Dugtrio', 1),
      USE('p1a: Skarmory'),
      SWAP('p1a: Skarmory', 1),
    )
    expect(run.commands(3)).toEqual(swap(NEAR, NEAR_LEFT, NEAR_RIGHT, [41, 40]))
    expect(run.order(3)?.near).toEqual([40, 41])
  })
})

// Scene: Dugtrio's Ally Switch puts Skarmory at the left, and Bob's Pokémon hit the one at each
// place. Every later event names its Pokémon by its new place, and the game must reach it there.
describe('an event after the swap', () => {
  const ALLY_SWITCH = [USE('p1a: Dugtrio'), SWAP('p1a: Dugtrio', 1)]

  it('reaches the Pokémon at the place the log names', () => {
    const run = written(
      ...ALLY_SWITCH,
      '|move|p2a: Tyranitar|Crunch|p1a: Skarmory',
      '|-damage|p1a: Skarmory|50/100',
      '|move|p2b: Zapdos|Crunch|p1b: Dugtrio',
      '|-damage|p1b: Dugtrio|70/100',
    )
    const aimed = (offset: number) =>
      run.commands(offset).map(({ command, args }) => [command, args])
    expect(aimed(2)[1]).toEqual(['SC_MOVE_ANIM', [FAR_LEFT, NEAR_LEFT, ANY, ANY]])
    expect(aimed(3)[0]).toEqual(['SC_OP_SUBTRACT_HP', [41, 50]])
    expect(aimed(4)[1]).toEqual(['SC_MOVE_ANIM', [FAR_RIGHT, NEAR_RIGHT, ANY, ANY]])
    expect(aimed(5)[0]).toEqual(['SC_OP_SUBTRACT_HP', [40, 30]])
  })

  it('faints the Pokémon at its new place, and no other', () => {
    const run = written(
      ...ALLY_SWITCH,
      '|move|p2a: Tyranitar|Crunch|p1a: Skarmory',
      '|-damage|p1a: Skarmory|0 fnt',
      '|faint|p1a: Skarmory',
    )
    const faints = [2, 3, 4].flatMap((offset) => run.commands(offset))
    expect(faints.filter(({ command }) => command === 'SC_FAINT')).toEqual([cmd('SC_FAINT', 41)])
  })

  // Scene: Skarmory, now at the left, goes out for Gengar: the game recalls the one that stands
  // there, and Gengar comes in at the left.
  it('recalls the Pokémon at the place of a switch right after it', () => {
    const run = written(...ALLY_SWITCH, '|switch|p1a: Gengar|Gengar, M|100/100')
    expect(run.commands(2)[0]).toEqual(cmd('SC_RECALL_MSG', NEAR, 41))
    expect(run.commands(2)).toContainEqual(cmd('SC_RECALL', NEAR_LEFT, ANY))
    expect(run.order(2)?.near).toEqual([42, 40, 41])
  })
})

// Scene: Skarmory fainted, so Showdown fails the move and logs no swap. The game puts nothing.
describe('Ally Switch with the ally fainted', () => {
  it('plays no swap and keeps the order', () => {
    const run = written(
      '|move|p2a: Tyranitar|Crunch|p1b: Skarmory',
      '|-damage|p1b: Skarmory|0 fnt',
      '|faint|p1b: Skarmory',
      '|move|p1a: Dugtrio|Ally Switch||[still]',
      '|-fail|p1a: Dugtrio|move: Ally Switch',
    )
    expect(run.commands(3).map(({ command }) => command)).not.toContain('SC_SWAP_POS')
    expect(run.order(4)?.near).toEqual([40, 41])
  })
})

// Scene: Alice's Zoroark leads on the left as Terrakion, and Skarmory on the right. The disguise
// ends, then Zoroark uses Ally Switch. The log names it at the right now, and the game holds the
// Pokémon that it posed as, mon ID 40, there.
describe('Ally Switch under a disguise', () => {
  const log = (...lines: string[]) =>
    buildBattleScript(
      `${[
        '|gen|5',
        '|gametype|doubles',
        '|player|p1|Alice|1|',
        '|player|p2|Bob|2|',
        '|teamsize|p1|3',
        '|teamsize|p2|2',
        '|poke|p1|Terrakion|item',
        '|poke|p1|Skarmory, M|item',
        '|poke|p1|Zoroark, M|item',
        '|poke|p2|Tyranitar, M|item',
        '|poke|p2|Zapdos|item',
        '|teampreview',
        '|start',
        '|switch|p1a: Terrakion|Terrakion|100/100',
        '|switch|p1b: Skarmory|Skarmory, M|100/100',
        '|switch|p2a: Tyranitar|Tyranitar, M|100/100',
        '|switch|p2b: Zapdos|Zapdos|100/100',
        '|turn|1',
        '|move|p2a: Tyranitar|Crunch|p1a: Terrakion',
        '|-damage|p1a: Terrakion|40/100',
        '|replace|p1a: Zoroark|Zoroark, M',
        '|-end|p1a: Zoroark|Illusion',
        ...lines,
      ].join('\n')}\n`,
    )

  it('reaches the real Pokémon at its new place', () => {
    const script = log(
      '|move|p1a: Zoroark|Ally Switch|p1a: Zoroark',
      '|swap|p1a: Zoroark|1|[from] move: Ally Switch',
      '|move|p2b: Zapdos|Crunch|p1b: Zoroark',
      '|-damage|p1b: Zoroark|10/100',
    )
    const { actions } = writeScript(script, NUMBERS)
    const last = actions
      .flat()
      .slice(-2)
      .flatMap(({ commands }) => commands)
    expect(last[0]?.command).toBe('SC_MOVE_MSG')
    expect(last[1]?.args.slice(0, 2)).toEqual([FAR_RIGHT, NEAR_RIGHT])
    expect(last).toContainEqual(cmd('SC_OP_SUBTRACT_HP', 40, 30))
  })
})
