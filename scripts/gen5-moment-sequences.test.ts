import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import type { Gen5Line } from '../src/gen5/backend/lines'
import { GEN5_LINES as LINE, lineId } from '../src/gen5/backend/lines'
import { gen5 } from '../src/gen5/backend/names'
import { buildGen5Replay } from '../src/gen5/backend/replay'
import { buildBattleScript } from '../src/script/build'
import { readReplay } from '../src/script/replay'
import { handLog } from './gen5-moment-hits'
import { ROOMY_NUMBERS as ROOMY } from './gen5-moment-room.fixtures'
import { SEQUENCES_TURNS } from './gen5-moment-sequences'
import { GEN5_PATHS } from './gen5-paths'

const ID = 'gen5ou-2718717830'
const LOG = readReplay(JSON.parse(readFileSync(`${GEN5_PATHS.replays}/${ID}.json`, 'utf8'))).log
const SEQUENCES = handLog(LOG, SEQUENCES_TURNS)
const LINES = SEQUENCES.split('\n')
/** The first line of the scene's log that starts with `text`. */
const lineOf = (text: string) => LINES.findIndex((line) => line.startsWith(text))

/** Each Pokémon's species by its name in the log, from its switch lines. */
const SPECIES = new Map(
  LINES.flatMap((line) => {
    const [, kind, who, details] = line.split('|')
    if (kind !== 'switch' && kind !== 'drag') return []
    return [[who?.slice(5) ?? '', details?.split(',')[0] ?? ''] as const]
  }),
)

// Scene: the scene run of #142 plays hand turns after the test replay's start, Politoed on the
// near side against Darmanitan in Politoed's rain: a switch by choice, U-turn's and Volt Switch's
// went-back lines, a faint, Baton Pass with no recall line, Natural Cure after the recall, and
// Roar's look before its drag.
describe('the sequences turns', () => {
  it('start at the first turn and end with Roar’s drag of Politoed', () => {
    expect(SEQUENCES_TURNS[0]).toBe('|turn|1')
    expect(SEQUENCES_TURNS.at(-2)).toBe('|drag|p1a: Politoed|Politoed, M|80/100')
  })

  it('use moves each Pokémon learns in Gen 5', async () => {
    const moves = SEQUENCES_TURNS.flatMap((line) => {
      const [, kind, user, move] = line.split('|')
      return kind === 'move' ? [[SPECIES.get(user?.slice(5) ?? '') ?? '?', move ?? '?']] : []
    })
    expect(moves.length).toBeGreaterThan(10)
    const learns = await Promise.all(
      moves.map(async ([species, move]) => [
        `${species ?? '?'} ${move ?? '?'}`,
        await gen5.learnsets.canLearn(species ?? '?', move ?? '?'),
      ]),
    )
    expect(learns.filter(([, can]) => can !== true)).toEqual([])
  })
})

/** Each sequence of the scene: a line its block holds, the commands in that order, and a line. */
const SEQUENCE_BLOCKS: [string, string[], Gen5Line | undefined][] = [
  [
    '|switch|p1a: Scizor|Scizor, F|100/100',
    ['SC_RECALL_MSG', 'SC_RECALL', 'SC_OP_CLEAR_FOR_SWITCH', 'SC_SEND_OUT'],
    undefined,
  ],
  [
    '|switch|p1a: Ferrothorn|Ferrothorn, F, shiny|100/100|[from] U-turn',
    ['SC_MSG_SET', 'SC_RECALL', 'SC_OP_CLEAR_FOR_SWITCH', 'SC_EFFECT_BY_POS', 'SC_SEND_OUT'],
    LINE.wentBack,
  ],
  ['|faint|p1a: Ferrothorn', ['SC_MSG_SET', 'SC_FAINT'], LINE.fainted],
  [
    '|switch|p1a: Scizor|Scizor, F|76/100|[from] Volt Switch',
    ['SC_MSG_SET', 'SC_RECALL', 'SC_OP_CLEAR_FOR_SWITCH', 'SC_EFFECT_BY_POS', 'SC_SEND_OUT'],
    LINE.wentBack,
  ],
  [
    '|switch|p1a: Tentacruel|Tentacruel, F|100/100|[from] Baton Pass',
    ['SC_OP_SET_CONDITION_FLAG', 'SC_RECALL', 'SC_SEND_OUT', 'SC_OP_BATON_PASS'],
    undefined,
  ],
  [
    '|-curestatus|p2a: Blissey|tox|[from] ability: Natural Cure',
    ['SC_RECALL_MSG', 'SC_RECALL', 'SC_OP_CURE_CONDITION', 'SC_OP_CLEAR_FOR_SWITCH', 'SC_SEND_OUT'],
    undefined,
  ],
  ['|move|p2a: Ninetales|Roar|p1a: Tentacruel', ['SC_MOVE_MSG', 'SC_MOVE_ANIM'], undefined],
  [
    '|drag|p1a: Politoed|Politoed, M|80/100',
    ['SC_RECALL', 'SC_OP_CLEAR_FOR_SWITCH', 'SC_SEND_OUT', 'SC_MSG_SET'],
    LINE.draggedOut,
  ],
]

describe('the sequences turns as blocks', () => {
  const replay = buildGen5Replay(buildBattleScript(SEQUENCES), ROOMY)
  const blockOf = (line: number) => replay.blocks.find((block) => block.lines.includes(line))

  it('give thirty blocks, each with commands', () => {
    expect(replay.blocks.map((block) => block.name)).toEqual(
      Array.from({ length: 30 }, (_, i) => `b${String(i + 1)}`),
    )
    expect(replay.blocks.filter((block) => block.commands.length === 0)).toEqual([])
  })

  it.each(SEQUENCE_BLOCKS)('play %s in its block', (text, commands, line) => {
    const at = lineOf(text)
    expect(at, text).toBeGreaterThan(0)
    const names = blockOf(at)?.commands.map((one) => one.command) ?? []
    expect(names.filter((name) => commands.includes(name))).toEqual(commands)
    if (line === undefined) return
    expect(blockOf(at)?.commands.map((one) => one.message)).toContain(lineId(ROOMY.text, line))
  })

  it('send no recall line for Baton Pass', () => {
    const block = blockOf(lineOf('|switch|p1a: Tentacruel'))
    expect(block?.commands.map((one) => one.command)).not.toContain('SC_RECALL_MSG')
    expect(block?.commands.map((one) => one.command)).not.toContain('SC_MSG_SET')
  })

  it('list no unplayed event: only the weather’s turns and Ferrothorn’s set', () => {
    const turn = lineOf('|turn|1')
    const listed = replay.fallbacks.filter((one) => one.line >= turn)
    expect(
      listed.filter((one) => one.kind !== 'line' || !('event' in one) || one.event !== 'weather'),
    ).toEqual([expect.objectContaining({ kind: 'set', line: lineOf('|switch|p1a: Ferrothorn') })])
  })
})
