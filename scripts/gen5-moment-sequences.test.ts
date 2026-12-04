import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import { GEN5_EFFECT_LINES as EFFECT_LINE } from '../src/gen5/backend/effect-lines'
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
// went-back lines, a faint, Baton Pass with no recall line, Natural Cure after the recall,
// Roar's look before its drag, Volt Absorb's heal and its line at full HP, a doll on each side,
// Scizor's doll hit as a quarter and broken as a quadruple, and a turn that Darmanitan's Custap
// Berry opens with no line. #159 adds Dig's release, Blissey back in after its Natural Cure, its
// Red Card and its Heal Bell for Darmanitan on the bench.
describe('the sequences turns', () => {
  it('start at the first turn and end with the cured Darmanitan back in', () => {
    expect(SEQUENCES_TURNS[0]).toBe('|turn|1')
    expect(SEQUENCES_TURNS).toContain('|drag|p1a: Politoed|Politoed, M|80/100')
    expect(SEQUENCES_TURNS.at(-1)).toBe('|switch|p2a: Darmanitan|Darmanitan, F|9/100')
    expect(SEQUENCES_TURNS).toContain('|-enditem|p2a: Darmanitan|Custap Berry|[eat]')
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
  [
    '|-heal|p1a: Thundurus|100/100|[from] ability: Volt Absorb',
    [
      'SC_MOVE_MSG',
      'SC_ABILITY_POPUP_IN',
      'SC_EFFECT_BY_POS',
      'SC_UPDATE_HP_GAUGE',
      'SC_MSG_SET',
      'SC_ABILITY_POPUP_OUT',
    ],
    EFFECT_LINE.absorbHeal,
  ],
  [
    '|-immune|p1a: Thundurus|[from] ability: Volt Absorb',
    ['SC_MOVE_MSG', 'SC_ABILITY_POPUP_IN', 'SC_MSG_SET', 'SC_ABILITY_POPUP_OUT'],
    EFFECT_LINE.noEffect,
  ],
  ['|-start|p2a: Ferrothorn|Substitute', ['SC_SUBSTITUTE_CREATE', 'SC_MSG_SET'], undefined],
  [
    '|-enditem|p2a: Darmanitan|Custap Berry|[eat]',
    ['SC_HIDE_MSG_WINDOW', 'SC_USE_HELD_ITEM'],
    undefined,
  ],
  [
    '|-activate|p2a: Darmanitan|item: Custap Berry|[consumed]',
    ['SC_MSG_SET', 'SC_OP_SET_ITEM', 'SC_OP_CONSUME_ITEM'],
    EFFECT_LINE.custapBerry,
  ],
  ['|-start|p1a: Scizor|Substitute', ['SC_SUBSTITUTE_CREATE', 'SC_MSG_SET'], undefined],
  [
    '|move|p2a: Darmanitan|Dig|p1a: Keldeo|[from] lockedmove',
    ['SC_MOVE_MSG', 'SC_MOVE_ANIM', 'SC_DAMAGE_PLURAL', 'SC_SET_MON_VISIBLE'],
    undefined,
  ],
  ['|switch|p2a: Blissey|Blissey, F|94/100', ['SC_RECALL_MSG', 'SC_SEND_OUT'], undefined],
  [
    '|-enditem|p2a: Blissey|Red Card|[of] p1a: Keldeo',
    ['SC_USE_HELD_ITEM', 'SC_MSG_SET', 'SC_OP_SET_ITEM', 'SC_OP_CONSUME_ITEM'],
    EFFECT_LINE.redCard,
  ],
  ['|drag|p1a: Tentacruel|Tentacruel, F|70/100', ['SC_RECALL', 'SC_SEND_OUT'], LINE.draggedOut],
  [
    '|-curestatus|p2: Darmanitan|tox|[msg]',
    ['SC_MOVE_MSG', 'SC_MOVE_ANIM', 'SC_MSG_STD', 'SC_OP_CURE_CONDITION', 'SC_MSG_SET'],
    undefined,
  ],
]

describe('the sequences turns as blocks', () => {
  const replay = buildGen5Replay(buildBattleScript(SEQUENCES), ROOMY, 'gen5ou-1')
  const blockOf = (line: number) => replay.blocks.find((block) => block.lines.includes(line))

  it('give sixty-five blocks, each with commands', () => {
    expect(replay.blocks.map((block) => block.name)).toEqual(
      Array.from({ length: 65 }, (_, i) => `b${String(i + 1)}`),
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

  it('play no animation for a Thunderbolt into Volt Absorb', () => {
    const into = LINES.flatMap((line, at) =>
      line.startsWith('|move|p2a: Starmie|Thunderbolt') ? [at] : [],
    )
    expect(into).toHaveLength(2)
    for (const at of into) {
      expect(blockOf(at)?.commands.map((one) => one.command)).not.toContain('SC_MOVE_ANIM')
    }
  })

  // Plan D7: the doll stands at the server's position of its holder, one on each side.
  it('put each doll at its holder’s position, one on each side', () => {
    const at = (text: string) =>
      blockOf(lineOf(text))?.commands.find((one) => one.command === 'SC_SUBSTITUTE_CREATE')
    const far = at('|-start|p2a: Ferrothorn|Substitute')?.args[0]
    const near = at('|-start|p1a: Scizor|Substitute')?.args[0]
    expect([far, near].sort()).toEqual([...ROOMY.battle.single.posClientIds.keys()])
  })

  // Plan D8: Power Whip on Scizor's doll is a quarter, Flare Blitz on it a quadruple.
  it.each([
    ['|-activate|p1a: Scizor|move: Substitute|[damage]', 'TYPE_EFFECTIVENESS_QUARTER'],
    ['|-end|p1a: Scizor|Substitute', 'TYPE_EFFECTIVENESS_QUADRUPLE'],
  ])('hit the doll of %s by the type chart', (text, degree) => {
    const hit = blockOf(lineOf(text))?.commands.find((one) => one.command === 'SC_DAMAGE_EFFECT')
    expect(hit?.args[1]).toBe(ROOMY.battle.constants[degree])
  })

  // Plan D3: Custap Berry's turn opens with no line, so the window hides before the berry; a turn
  // that opens with a move's line hides nothing.
  it('open Custap Berry’s turn with the hidden window, and a move’s turn with its line', () => {
    const first = (text: string) => blockOf(lineOf(text))?.commands[0]?.command
    expect(first('|-enditem|p2a: Darmanitan|Custap Berry|[eat]')).toBe('SC_HIDE_MSG_WINDOW')
    expect(first('|move|p2a: Darmanitan|Flare Blitz|p1a: Scizor')).toBe('SC_MOVE_MSG')
  })

  it('send no recall line for Baton Pass', () => {
    const block = blockOf(lineOf('|switch|p1a: Tentacruel'))
    expect(block?.commands.map((one) => one.command)).not.toContain('SC_RECALL_MSG')
    expect(block?.commands.map((one) => one.command)).not.toContain('SC_MSG_SET')
  })

  it('list no unplayed event: only the weather’s turns, Ferrothorn’s set and Dig’s charge', () => {
    const turn = lineOf('|turn|1')
    // A name the invented room cuts short is the party's row, at a switch-in (#142).
    const listed = replay.fallbacks.filter((one) => one.line >= turn && one.kind !== 'name')
    expect(
      listed.filter((one) => one.kind !== 'line' || !('event' in one) || one.event !== 'weather'),
    ).toEqual([
      expect.objectContaining({ kind: 'set', line: lineOf('|switch|p1a: Ferrothorn') }),
      expect.objectContaining({ line: lineOf('|move|p2a: Darmanitan|Dig||') }),
      expect.objectContaining({ line: lineOf('|-prepare|p2a: Darmanitan|Dig') }),
    ])
  })
})
