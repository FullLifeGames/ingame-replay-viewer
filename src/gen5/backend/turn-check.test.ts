import { describe, expect, it } from 'vitest'

import type { BattleScript } from '../../script/events.ts'
import {
  DOUBLES_NEXT,
  doublesScriptOf,
  gen5ScriptOf,
  NEXT,
  refIn,
  scriptOf,
} from '../../script/testing.ts'
import type { ServerCommand } from '../server-cmd.ts'
import { GEN5_EFFECT_LINES as LINES } from './effect-lines.ts'
import { constant } from './effect-testing.ts'
import { lineId } from './lines.ts'
import { writeScript } from './moves.ts'
import { gen5Move } from './names.ts'
import { buildGen5Replay } from './replay.ts'
import { REPLAY_NUMBERS as NUMBERS } from './replay.fixtures.ts'

// The invented battle of REPLAY_NUMBERS: Alice's Dugtrio, mon ID 40, against Bob's Tyranitar, 10.
// Its values hold 4 turns for Taunt, 5 for Encore, 9 for a bind and 7 for Perish Song, and a turn
// more for a Pokémon that acted. Line 0 is `|turn|1`. ServerControl_TurnCheckConditions puts
// SC_OP_CONDITION_TURN_CHECK once after the end lines of a turn, and BattleMon_TickCondition
// counts each condition up in the client (#202).
const DUGTRIO = 40
const TYRANITAR = 10
const CHECK = 'SC_OP_CONDITION_TURN_CHECK'

/** The check over `monIds`, which the fixture packs seven bits each into four slots. */
function check(...monIds: number[]): ServerCommand {
  const slots = [77, 90, 81, 66].map((empty, slot) => monIds[slot] ?? empty)
  const packed = slots.reduce((sum, monId, slot) => sum + monId * 128 ** slot, 0)
  return { command: CHECK, args: [monIds.length, 9, packed] }
}

const BOTH = check(TYRANITAR, DUGTRIO)

const cure = (monId: number, condition: string): ServerCommand => ({
  command: 'SC_OP_CURE_MOVE_CONDITION',
  args: [monId, constant(condition)],
})

const line = (name: keyof typeof LINES, ...args: number[]): ServerCommand => ({
  command: LINES[name].bank === 'set' ? 'SC_MSG_SET' : 'SC_MSG_STD',
  message: lineId(NUMBERS.text, LINES[name]),
  args,
})

/** What `script` writes for each line counted from `|turn|1`, at `from`. */
function writtenOn(script: BattleScript, from: number) {
  const events = writeScript(script, NUMBERS).actions.flat()
  const at = (index: number) =>
    events.flatMap((event) => (event.line === from + index ? event.commands : []))
  const checks = events.flatMap(({ line: where, commands }) =>
    commands.some(({ command }) => command === CHECK) ? [where - from] : [],
  )
  return { at, checks }
}

const written = (...lines: string[]) => writtenOn(gen5ScriptOf('|turn|1', ...lines), NEXT)

/** A turn's end with the residual `lines`, and the next turn's number. */
const endOf = (turn: number, ...lines: string[]) => [
  '|',
  ...lines,
  '|upkeep',
  `|turn|${String(turn + 1)}`,
]

/** The ends of the turns from `first` to `last` with no residual line. */
const ends = (first: number, last: number) =>
  Array.from({ length: last - first + 1 }, (_, i) => endOf(first + i)).flat()

const TAUNT = ['|move|p2a: Tyranitar|Taunt|p1a: Dugtrio', '|-start|p1a: Dugtrio|move: Taunt']
const TAUNT_ENDS = '|-end|p1a: Dugtrio|move: Taunt'
const ENCORE = [
  '|move|p1a: Dugtrio|Earthquake|p2a: Tyranitar',
  '|-damage|p2a: Tyranitar|90/100',
  '|move|p2a: Tyranitar|Encore|p1a: Dugtrio',
  '|-start|p1a: Dugtrio|Encore',
]
const ENCORE_ENDS = '|-end|p1a: Dugtrio|Encore'
const WRAP = [
  '|move|p2a: Tyranitar|Wrap|p1a: Dugtrio',
  '|-damage|p1a: Dugtrio|90/100',
  '|-activate|p1a: Dugtrio|move: Wrap|[of] p2a: Tyranitar',
]
const WRAP_ENDS = '|-end|p1a: Dugtrio|Wrap|[partiallytrapped]'
const FREED = line('freedFromBind', DUGTRIO, gen5Move('Wrap'))

// Scene: a foe taunts the player's Dugtrio, and the Taunt runs its turns. Without the checks the
// client keeps it, and the menu refuses Dugtrio's status moves until it leaves the field.
describe('a Taunt that runs its turns', () => {
  const lines = [...TAUNT, ...ends(1, 3), ...endOf(4, TAUNT_ENDS), ...ends(5, 6)]
  const all = written(...lines)
  const turnLines = lines.flatMap((text, i) => (text.startsWith('|turn|') ? [i + 1] : []))

  it('sends a check at the end of each of its turns and none after', () => {
    expect(all.checks).toEqual(turnLines.slice(0, 4))
    expect(all.checks.map((at) => all.at(at))).toEqual([[BOTH], [BOTH], [BOTH], [BOTH]])
  })

  it('says its end with no cure, as the last check clears it', () => {
    expect(all.at(lines.indexOf(TAUNT_ENDS) + 1)).toContainEqual(line('tauntWoreOff', DUGTRIO))
    expect(all.at(lines.indexOf(TAUNT_ENDS) + 1)).not.toContainEqual(
      cure(DUGTRIO, 'CONDITION_TAUNT'),
    )
  })

  it('plays the check as a block of its own in a turn with no residual line', () => {
    const script = gen5ScriptOf('|turn|1', ...lines)
    const { blocks } = buildGen5Replay(script, NUMBERS, 'gen5ou-1')
    const first = (turnLines[0] ?? 0) + NEXT
    expect(blocks.find((block) => block.lines.includes(first))).toMatchObject({
      lines: [first],
      commands: [BOTH],
    })
  })
})

// Scene: the encored move runs out of PP, so Showdown ends the Encore before its turns; the game
// cures it there (ServerControl_CureCondition's op) and then says its end.
describe('a condition that ends before its turns', () => {
  it('cures an Encore before its line, and no check follows', () => {
    const lines = [...ENCORE, ...ends(1, 1), ...endOf(2, ENCORE_ENDS), ...ends(3, 3)]
    const all = written(...lines)
    expect(all.at(lines.indexOf(ENCORE_ENDS) + 1).slice(-2)).toEqual([
      cure(DUGTRIO, 'CONDITION_ENCORE'),
      line('encoreEnded', DUGTRIO),
    ])
    expect(all.checks).toEqual([lines.indexOf('|turn|2') + 1])
  })

  // Scene: Showdown draws a bind's turns, and the value carries the most of them: one battle ends
  // it a turn early, the other with the count.
  it('cures a bind a turn before its most turns, and says its last turn alone', () => {
    const early = [...WRAP, ...ends(1, 7), ...endOf(8, WRAP_ENDS)]
    const last = [...WRAP, ...ends(1, 8), ...endOf(9, WRAP_ENDS)]
    const endsWith = (lines: string[]) =>
      written(...lines)
        .at(lines.indexOf(WRAP_ENDS) + 1)
        .filter(({ command }) => command !== 'SC_HIDE_MSG_WINDOW')
    expect(endsWith(early)).toEqual([cure(DUGTRIO, 'CONDITION_BIND'), FREED])
    expect(endsWith(last)).toEqual([FREED])
    expect(written(...last).checks).toHaveLength(9)
  })

  // Scene: Dugtrio's Rapid Spin frees it in the middle of the bind's last turn. The server cures it
  // there, so the turn's own check finds nothing to clear.
  it('cures a bind that ends in the middle of its last turn', () => {
    const spin = '|move|p1a: Dugtrio|Rapid Spin|p2a: Tyranitar'
    const lines = [...WRAP, ...ends(1, 8), spin, WRAP_ENDS, ...ends(9, 9)]
    const all = written(...lines)
    expect(all.at(lines.indexOf(WRAP_ENDS) + 1)).toEqual([cure(DUGTRIO, 'CONDITION_BIND'), FREED])
    expect(all.checks).toHaveLength(8)
  })

  it('says the end alone where the log outlasts the count, with no check after the last turn', () => {
    const lines = [...TAUNT, ...ends(1, 5), ...endOf(6, TAUNT_ENDS)]
    const all = written(...lines)
    expect(all.at(lines.indexOf(TAUNT_ENDS) + 1)).not.toContainEqual(
      cure(DUGTRIO, 'CONDITION_TAUNT'),
    )
    expect(all.checks).toHaveLength(4)
  })
})

describe('two conditions at once', () => {
  // Scene: Taunt and Encore start in turns that let both end at the end of turn 5.
  it('clears both with one check at the end of their last turn', () => {
    const lines = [
      ...['|move|p1a: Dugtrio|Earthquake|p2a: Tyranitar', '|-damage|p2a: Tyranitar|90/100'],
      ...ends(1, 1),
      ...['|move|p2a: Tyranitar|Encore|p1a: Dugtrio', '|-start|p1a: Dugtrio|Encore'],
      ...ends(2, 2),
      ...TAUNT,
      ...ends(3, 5),
      ...endOf(6, TAUNT_ENDS, ENCORE_ENDS),
      ...ends(7, 7),
    ]
    const all = written(...lines)
    const at = lines.indexOf(TAUNT_ENDS) + 1
    expect(all.at(at + 1)).toEqual([line('encoreEnded', DUGTRIO)])
    expect(all.at(at)).not.toContainEqual(cure(DUGTRIO, 'CONDITION_TAUNT'))
    expect(all.checks).toHaveLength(5)
    expect(all.checks.at(-1)).toBe(lines.indexOf('|turn|7') + 1)
  })
})

// Scene: a Pokémon falls at the turn's end, and its side sends the next one in before the next
// turn begins. The check belongs to the turn that ends, so it stands before the send-in, where a
// live battle's log goes on after the choice (#177).
describe('the check at a turn that fells a Pokémon', () => {
  it('leaves the fallen one out and stands before the send-in', () => {
    const lines = [
      '|move|p1b: Skarmory|Steel Wing|p2a: Tyranitar',
      '|-damage|p2a: Tyranitar|90/100',
      '|move|p2a: Tyranitar|Encore|p1b: Skarmory',
      '|-start|p1b: Skarmory|Encore',
      '|',
      '|-damage|p1a: Dugtrio|0 fnt|[from] psn',
      '|faint|p1a: Dugtrio',
      '|upkeep',
      '|switch|p1a: Blissey|Blissey, F|100/100',
      '|turn|2',
    ]
    const script = doublesScriptOf('|turn|1', ...lines)
    const all = writtenOn(script, DOUBLES_NEXT)
    expect(refIn(script, 'near', 'Blissey').side).toBe('near')
    expect(all.at(9)[0]).toEqual(check(10, 11, 41))
    expect(all.checks).toEqual([9])
  })

  it('waits for the turn’s end where a Pokémon comes in in the middle of the turn', () => {
    const lines = [
      ...TAUNT,
      '|move|p2a: Tyranitar|U-turn|p1a: Dugtrio',
      '|switch|p2a: Skarmory|Skarmory, M|100/100|[from] U-turn',
      ...ends(1, 1),
    ]
    expect(written(...lines).checks).toEqual([lines.indexOf('|turn|2') + 1])
  })

  it('stands at the next turn’s line in a log with no line for the turn’s end', () => {
    expect(written(...TAUNT, '|turn|2').checks).toEqual([3])
  })
})

describe('a count that goes before its end', () => {
  it('sends no check once the Pokémon that held it left or fainted', () => {
    const leaves = [...TAUNT, ...ends(1, 1), '|switch|p1a: Skarmory|Skarmory, M|100/100']
    expect(written(...leaves, ...ends(2, 3)).checks).toEqual([5])
    const faints = [
      ...[...TAUNT, '|move|p2a: Tyranitar|Crunch|p1a: Dugtrio'],
      ...['|-damage|p1a: Dugtrio|0 fnt', '|faint|p1a: Dugtrio', '|', '|upkeep'],
      ...['|switch|p1a: Skarmory|Skarmory, M|100/100', '|turn|2'],
    ]
    expect(written(...faints).checks).toEqual([])
  })

  // Scene: Dugtrio under Taunt is recalled and sent in again. SC_OP_CLEAR_FOR_SWITCH drops the
  // client's count with it, so the turns after send no check.
  it('sends no check for a count that a recall dropped', () => {
    const lines = [
      ...[...TAUNT, ...ends(1, 1), '|switch|p1a: Skarmory|Skarmory, M|100/100'],
      ...[...ends(2, 2), '|switch|p1a: Dugtrio|Dugtrio, M|100/100', ...ends(3, 3)],
    ]
    expect(written(...lines).checks).toEqual([5])
  })

  // Scene: Perish Song's count of 0 faints its Pokémon, so no check names it at that turn's end.
  it('counts Perish Song at each turn’s end until its count of 0', () => {
    const song = [
      '|move|p1a: Dugtrio|Perish Song|p1a: Dugtrio',
      '|-start|p1a: Dugtrio|perish3|[silent]',
      '|-start|p2a: Tyranitar|perish3|[silent]',
      '|-fieldactivate|move: Perish Song',
    ]
    const zero = ['|-start|p2a: Tyranitar|perish0', '|faint|p2a: Tyranitar']
    const lines = [...song, ...ends(1, 1), ...endOf(2, ...zero)]
    const all = written(...lines)
    expect(all.checks.map((at) => all.at(at))).toEqual([[BOTH], [check(DUGTRIO)]])
  })
})

// Scene: Dugtrio wraps Tyranitar, its ally Skarmory traps it with Mean Look and leaves. The pair
// cures what hangs on Skarmory alone, so Dugtrio's bind counts on (BattleMon_CureConditionsFromMon).
it('keeps the count of a bind where another trapper leaves', () => {
  const lines = [
    '|move|p1a: Dugtrio|Wrap|p2a: Tyranitar',
    '|-damage|p2a: Tyranitar|90/100',
    '|-activate|p2a: Tyranitar|move: Wrap|[of] p1a: Dugtrio',
    '|move|p1b: Skarmory|Mean Look|p2a: Tyranitar',
    '|-activate|p2a: Tyranitar|trapped',
    ...ends(1, 1),
    '|switch|p1b: Blissey|Blissey, F|100/100',
    ...ends(2, 2),
    '|switch|p1a: Skarmory|Skarmory, M|100/100',
    ...ends(3, 3),
  ]
  const all = writtenOn(doublesScriptOf('|turn|1', ...lines), DOUBLES_NEXT)
  expect(all.checks).toEqual([lines.indexOf('|turn|2') + 1, lines.indexOf('|turn|3') + 1])
})

// Scene: a battle with none of the four conditions plays as it did before (replays-kept.test.ts
// holds the test replays to it).
it('sends no check where no counted condition stands', () => {
  const lines = ['|move|p1a: Dugtrio|Mean Look|p2a: Tyranitar', '|-activate|p2a: Tyranitar|trapped']
  expect(written(...lines, ...ends(1, 3)).checks).toEqual([])
  expect(writtenOn(scriptOf('|turn|1', ...ends(1, 2)), NEXT).checks).toEqual([])
})
