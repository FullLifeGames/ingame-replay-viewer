import { describe, expect, it } from 'vitest'

import { gen5ScriptOf, NEXT } from '../../script/testing.ts'
import { writeScript } from './moves.ts'
import { REPLAY_NUMBERS as NUMBERS } from './replay.fixtures.ts'

// The invented battle of REPLAY_NUMBERS: Alice's Dugtrio, mon ID 40, against Bob's Tyranitar, 10.
// ServerControl_TurnCheck counts the conditions on before the sides' and the fields' ends, so the
// check of a turn stands before its first such end (#225). Line 0 is `|turn|1`.
const CHECK = 'SC_OP_CONDITION_TURN_CHECK'
const CURE = 'SC_OP_CURE_MOVE_CONDITION'

/** The commands of each line counted from `|turn|1`, and the lines that carry a check. */
function written(...lines: string[]) {
  const events = writeScript(gen5ScriptOf('|turn|1', ...lines), NUMBERS).actions.flat()
  const names = (index: number) =>
    events.flatMap((event) =>
      event.line === NEXT + index ? event.commands.map(({ command }) => command) : [],
    )
  const checks = events.flatMap(({ line, commands }) =>
    commands.some(({ command }) => command === CHECK) ? [line - NEXT] : [],
  )
  return { names, checks, all: events.flatMap(({ commands }) => commands) }
}

/** The index of `text` among `lines`, counted from `|turn|1`. */
const at = (lines: readonly string[], text: string) => lines.indexOf(text) + 1

const endOf = (turn: number, ...lines: string[]) => [
  '|',
  ...lines,
  '|upkeep',
  `|turn|${String(turn + 1)}`,
]

const TAUNT = ['|move|p2a: Tyranitar|Taunt|p1a: Dugtrio', '|-start|p1a: Dugtrio|move: Taunt']
const TAILWIND = [
  '|move|p1a: Dugtrio|Tailwind|p1a: Dugtrio',
  '|-sidestart|p1: Alice|move: Tailwind',
]
const TAILWIND_ENDS = '|-sideend|p1: Alice|move: Tailwind'
const ROOM = [
  '|move|p2a: Tyranitar|Trick Room|p2a: Tyranitar',
  '|-fieldstart|move: Trick Room|[of] p2a: Tyranitar',
]
const ROOM_ENDS = '|-fieldend|move: Trick Room'

describe('the check in a turn that ends a side’s or a field’s condition', () => {
  it('stands before Tailwind’s end while Perish Song counts', () => {
    const lines = [
      '|move|p1a: Dugtrio|Perish Song|p1a: Dugtrio',
      '|-start|p1a: Dugtrio|perish3|[silent]',
      '|-start|p2a: Tyranitar|perish3|[silent]',
      '|-fieldactivate|move: Perish Song',
      ...TAILWIND,
      ...endOf(1, '|-start|p1a: Dugtrio|perish3', '|-start|p2a: Tyranitar|perish3', TAILWIND_ENDS),
    ]
    const all = written(...lines)
    expect(all.checks).toEqual([at(lines, TAILWIND_ENDS)])
    expect(all.names(at(lines, TAILWIND_ENDS))[0]).toBe(CHECK)
  })

  it('comes after the hidden window where the end is the turn’s first line', () => {
    const lines = [...TAUNT, ...TAILWIND, ...endOf(1, TAILWIND_ENDS)]
    const names = written(...lines).names(at(lines, TAILWIND_ENDS))
    expect(names.slice(0, 2)).toEqual(['SC_HIDE_MSG_WINDOW', CHECK])
  })

  it('stands once before Trick Room’s end, after Taunt’s, which needs no cure', () => {
    const taunt = '|-end|p1a: Dugtrio|move: Taunt'
    const turns = [1, 2, 3].flatMap((turn) => endOf(turn))
    const lines = [
      ...TAUNT,
      ...ROOM,
      ...TAILWIND,
      ...turns,
      ...endOf(4, taunt, TAILWIND_ENDS, ROOM_ENDS),
    ]
    const all = written(...lines)
    expect(all.checks.at(-1)).toBe(at(lines, TAILWIND_ENDS))
    expect(all.checks).toHaveLength(4)
    expect(all.all.map(({ command }) => command)).not.toContain(CURE)
  })

  it('stands before a field’s end as before a side’s', () => {
    const lines = [...TAUNT, ...ROOM, ...endOf(1, ROOM_ENDS)]
    expect(written(...lines).checks).toEqual([at(lines, ROOM_ENDS)])
  })

  it('stays at the turn’s end where a move takes a side’s condition away', () => {
    const lines = [
      ...TAUNT,
      ...TAILWIND,
      '|move|p2a: Tyranitar|Defog|p1a: Dugtrio',
      `${TAILWIND_ENDS}|[from] move: Defog|[of] p2a: Tyranitar`,
      ...endOf(1),
    ]
    expect(written(...lines).checks).toEqual([at(lines, '|turn|2')])
  })
})

// Scene: the logs of Gen 2 to 4 write a side's end before the ends of the conditions, so the
// turn's check has counted by the time the condition ends. A count of 2 before the turn's end then
// stands at 1, and only the server's cure clears it in the client. Gen 5 writes the condition's
// end first, where the check still comes. The client holds Taunt for 4 checks and Wrap for 9.
const HELD = [
  {
    name: 'Taunt',
    start: TAUNT,
    end: '|-end|p1a: Dugtrio|move: Taunt',
    turns: 4,
  },
  {
    name: 'Wrap',
    start: [
      '|move|p2a: Tyranitar|Wrap|p1a: Dugtrio',
      '|-damage|p1a: Dugtrio|90/100',
      '|-activate|p1a: Dugtrio|move: Wrap|[of] p2a: Tyranitar',
    ],
    end: '|-end|p1a: Dugtrio|Wrap|[partiallytrapped]',
    turns: 9,
  },
] as const

describe.each(HELD)('$name’s end in a turn that ends a side’s condition', (held) => {
  const { start, end, turns } = held

  /** The commands of the condition's end at the end of turn `turn`, in `order`. */
  function ending(turn: number, order: readonly string[]) {
    const before = Array.from({ length: turn - 1 }, (_, i) => endOf(i + 1)).flat()
    const lines = [...start, ...TAILWIND, ...before, ...endOf(turn, ...order)]
    return written(...lines).names(at(lines.slice(0, -1), end))
  }

  it.each([
    ['after the side’s end', [TAILWIND_ENDS, end]],
    ['before it, as Gen 5 logs it', [end, TAILWIND_ENDS]],
  ])('cures a count of 2 before its line %s', (_, order) => {
    const own = ending(turns - 1, order).filter((one) => one !== CHECK && !one.includes('WINDOW'))
    expect(own).toEqual([CURE, 'SC_MSG_SET'])
  })

  it.each([
    ['after the side’s end', [TAILWIND_ENDS, end]],
    ['before it, as Gen 5 logs it', [end, TAILWIND_ENDS]],
  ])('sends no cure for a count of 1 %s', (_, order) => {
    expect(ending(turns, order)).not.toContain(CURE)
  })
})
