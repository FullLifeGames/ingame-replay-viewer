import { describe, expect, it } from 'vitest'

import { buildGen5Replay } from '../src/gen5/backend/replay.ts'
import { REPLAY_NUMBERS } from '../src/gen5/backend/replay.fixtures.ts'
import { buildBattleScript } from '../src/script/build.ts'
import type { ScriptEvent } from '../src/script/events.ts'
import { readReplay } from '../src/script/replay.ts'
import { notShownRows } from '../src/web/gen5/not-shown.ts'
import { loadReplay } from '../src/web/gen5/replay-load.ts'
import { loadFailedLine } from '../src/web/gen5/replay-words.ts'
import GEN3_JSON from '../test/fixtures/replays/gen3ou-2717564545.json'
import { blockReport, endLines, notShownLines, runSummary, teamLines } from './gen5-replay-log.ts'

// Every frame and line number here is invented. A block, an end and a fallback hold a line's
// 0-based index into LINES; the log prints it counted from 1, as both pages do (#133).

const LINES = [
  '|turn|8',
  '|move|p2a: Ninetales|Solar Beam||[still]',
  '|-prepare|p2a: Ninetales|Solar Beam',
  '|-damage|p1a: Politoed|21/100',
  '|move|p1a: Politoed|Toxic|p2a: Ninetales',
  '|-status|p2a: Ninetales|tox',
  '|faint|p1a: Politoed',
]
const BLOCKS = [
  { name: 'b1', lines: [1, 2, 3] },
  { name: 'b2', lines: [4, 5] },
  { name: 'b3', lines: [6] },
]
const mark = (name: string, frame: number) => ({ name, frame })

// Scene: the run's log names what each block showed, so a frame of the run reads against the
// battle log.
describe('blockReport', () => {
  it('gives each block its answer frame, its frames against the limit and its lines', () => {
    const marks = [
      mark('battle', 100),
      mark('hp-before', 4111),
      mark('b1-001', 4112),
      mark('b1-answered', 4311),
      mark('b2-answered', 4561),
      mark('b3-answered', 4611),
    ]
    expect(blockReport(BLOCKS, marks, LINES)).toEqual([
      'b1: answered at frame 4311, 200 frames of 3000; lines 2, 3, 4: |move|p2a: Ninetales|Solar Beam||[still] / |-prepare|p2a: Ninetales|Solar Beam / |-damage|p1a: Politoed|21/100',
      'b2: answered at frame 4561, 250 frames of 3000; lines 5, 6: |move|p1a: Politoed|Toxic|p2a: Ninetales / |-status|p2a: Ninetales|tox',
      'b3: answered at frame 4611, 50 frames of 3000; lines 7: |faint|p1a: Politoed',
    ])
  })

  it('names a block with no answer mark, and gives no count after it', () => {
    const marks = [mark('hp-before', 4111), mark('b2-answered', 4561)]
    expect(blockReport(BLOCKS, marks, LINES)).toEqual([
      'b1: no answer mark; lines 2, 3, 4: |move|p2a: Ninetales|Solar Beam||[still] / |-prepare|p2a: Ninetales|Solar Beam / |-damage|p1a: Politoed|21/100',
      'b2: answered at frame 4561; lines 5, 6: |move|p1a: Politoed|Toxic|p2a: Ninetales / |-status|p2a: Ninetales|tox',
      'b3: no answer mark; lines 7: |faint|p1a: Politoed',
    ])
  })

  // Scene: a printed block sends the carrier, so its text in the box is our page (#118): the log
  // names the page as the replay holds it, never the RAM a mark read.
  it('names the page a printed block writes into the text box', () => {
    const lines = [...LINES, '|-message|isolatedstar forfeited.', '|win|abc2158']
    const blocks = [
      { name: 'b4', lines: [7], print: 'isolatedstar forfeited.' },
      { name: 'b5', lines: [8], print: 'abc2158 won\nthe battle!' },
    ]
    const marks = [mark('hp-before', 4611), mark('b4-answered', 4711), mark('b5-answered', 4831)]
    expect(blockReport(blocks, marks, lines)).toEqual([
      'b4: answered at frame 4711, 100 frames of 3000; lines 8: |-message|isolatedstar forfeited.; prints "isolatedstar forfeited."',
      'b5: answered at frame 4831, 120 frames of 3000; lines 9: |win|abc2158; prints "abc2158 won" / "the battle!"',
    ])
  })
})

// Scene: a replay that ends on a forfeit: the forfeit prints in the text box (#118), the game
// holds the last scene, and the log names the winner and each message after the last turn.
describe('endLines', () => {
  it('names the winner and each message after the last turn', () => {
    const end = {
      result: { kind: 'win', line: 9, side: 'far', name: 'abc2158' },
      messages: [{ kind: 'message', line: 7, text: 'isolatedstar forfeited.' }],
    } as const
    expect(endLines(end)).toEqual([
      'end: abc2158 won (the far side, line 10)',
      'end: printed in the text box: "isolatedstar forfeited." (line 8)',
    ])
  })

  it('names a winner of neither side, a tie and a log with no end', () => {
    const win = { kind: 'win', line: 9, name: 'Carol' } as const
    expect(endLines({ result: win, messages: [] })).toEqual(['end: Carol won (line 10)'])
    const tie = { kind: 'tie', line: 4 } as const
    expect(endLines({ result: tie, messages: [] })).toEqual(['end: a tie (line 5)'])
    expect(endLines({ result: undefined, messages: [] })).toEqual(['end: the log names no winner'])
  })
})

// Scene: a whole run's log names a fallback of the team by the line the page's row shows, so
// "team: line 4" and the row "Line 4" point at one battle log line (#133).
describe('the log lines counted from 1', () => {
  it('counts every line from 1, as the pages do', () => {
    const fallbacks = [
      { line: 3, kind: 'set', detail: 'the log reveals nothing of Politoed' },
      { line: 0, kind: 'team', detail: 'the far side shows 5 of 6' },
    ] as const
    expect(teamLines(fallbacks)).toEqual([
      'team: line 4, set: the log reveals nothing of Politoed',
      'team: line 1, team: the far side shows 5 of 6',
    ])
    const past = [{ name: 'b9', lines: [6, 7] }]
    expect(blockReport(past, [], LINES)).toEqual([
      'b9: no answer mark; lines 7, 8: |faint|p1a: Politoed / (no log line 8)',
    ])
  })
})

describe('notShownLines', () => {
  it('gives a line per kind with its events counted', () => {
    const list = { unplayed: { weather: 2, status: 1 }, line: { message: 1 } }
    expect(notShownLines(list)).toEqual([
      'not shown, unplayed: weather 2, status 1',
      'not shown, line: message 1',
    ])
  })

  it('says so when the game shows everything', () => {
    expect(notShownLines({})).toEqual(['not shown: nothing'])
  })
})

// Scene: the run's last line, for the issue's evidence: the blocks answered, the longest block
// against its limit, the frames of the play and the wall time.
describe('runSummary', () => {
  it('gives the blocks answered, the longest block, the frames of the play and the wall time', () => {
    const marks = [
      mark('hp-before', 4111),
      mark('b1-answered', 4311),
      mark('b2-answered', 4561),
      mark('end', 4561),
      mark('last-scene', 5270),
    ]
    expect(runSummary(BLOCKS, marks, 2_472_000)).toBe(
      'run: 2 of 3 blocks answered; longest b2, 250 frames of 3000; 1159 frames from hp-before to last-scene; wall 41.2 min',
    )
  })

  it('says so when no block was answered and the last scene has no mark', () => {
    expect(runSummary(BLOCKS, [mark('hp-before', 4111)], 60_000)).toBe(
      'run: 0 of 3 blocks answered; no block answered; no frames from hp-before to last-scene; wall 1.0 min',
    )
  })
})

// Scene: the visitor reads "Line 25" beside a row of gen3ou-2717564545 on the Gen 5 page, and the
// run's log names that fallback by the same number, the log line the row quotes (#170). A build
// that fails names its log line the same way on the page's stop line and in the run's output,
// which prints the error's message as it is.
describe('the run log beside the page', () => {
  const ID = 'gen3ou-2717564545'
  const { replay, lines } = loadReplay(GEN3_JSON, REPLAY_NUMBERS)

  it('numbers each fallback as the "Not shown" list does, at the line the row quotes', () => {
    const logged = teamLines(replay.fallbacks).map((text) => {
      const [, number = '', detail = ''] = /^team: line (\d+), \w+: (.*)$/.exec(text) ?? []
      return [Number(number), detail, lines[Number(number) - 1]].join(' | ')
    })
    const rows = notShownRows({ dropped: [], fallbacks: replay.fallbacks }, lines)
    const listed = rows.map(({ line, detail = '', text }) => [line, detail, text].join(' | '))
    expect(logged.length).toBeGreaterThan(0)
    expect(logged.toSorted()).toEqual(listed.toSorted())
  })

  it("names a failed build's log line from 1, on the page as in the run", () => {
    const script = buildBattleScript(readReplay(GEN3_JSON).log)
    const at = script.events.findIndex(({ line }) => line >= 41)
    const unknown = { kind: 'notAKind', line: 41 } as unknown as ScriptEvent
    const events = [...script.events.slice(0, at), unknown, ...script.events.slice(at)]
    const build = () => buildGen5Replay({ ...script, events }, REPLAY_NUMBERS, ID)
    const message = 'no Gen 5 rule for the event kind notAKind (log line 42)'
    expect(build).toThrow(new Error(message))
    expect(loadFailedLine(ID, message)).toBe(`The page could not build ${ID}: ${message}`)
  })
})
