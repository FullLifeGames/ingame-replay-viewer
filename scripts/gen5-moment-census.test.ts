import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import { GEN5_EFFECT_LINES as LINE } from '../src/gen5/backend/effect-lines'
import type { Gen5Line } from '../src/gen5/backend/lines'
import { lineId } from '../src/gen5/backend/lines'
import { buildGen5Replay } from '../src/gen5/backend/replay'
import { buildBattleScript } from '../src/script/build'
import { readReplay } from '../src/script/replay'
import { CENSUS_TURNS } from './gen5-moment-census'
import { handLog } from './gen5-moment-hits'
import { ROOMY_NUMBERS as ROOMY } from './gen5-moment-room.fixtures'
import { GEN5_PATHS } from './gen5-paths'

const ID = 'gen5ou-2718717830'
const LOG = readReplay(JSON.parse(readFileSync(`${GEN5_PATHS.replays}/${ID}.json`, 'utf8'))).log
const CENSUS = handLog(LOG, CENSUS_TURNS)
const LINES = CENSUS.split('\n')
/** The first line of the census log that starts with `text`. */
const lineOf = (text: string) => LINES.findIndex((line) => line.startsWith(text))
/** Every line of the census log that starts with `text`. */
const linesOf = (text: string) => LINES.flatMap((line, i) => (line.startsWith(text) ? [i] : []))

// Scene: the scene run of #141 plays fifteen hand turns after the test replay's start, Politoed
// on the near side against Darmanitan in Politoed's rain: Protect's block, Focus Punch into
// Ferrothorn with Iron Barbs and Rocky Helmet, Spikes, a drain, Trick, Pursuit on a switch, a
// switch-in onto the Spikes, Soft-Boiled, a recoil, Rain Dish and Black Sludge, Rapid Spin's
// clearing, Recover, and Thrash with its locked turn.
describe('the census turns', () => {
  it('start at the first turn and end with the locked Thrash’s hit', () => {
    expect(CENSUS_TURNS[0]).toBe('|turn|1')
    expect(CENSUS_TURNS.at(-2)).toBe(
      '|move|p2a: Darmanitan|Thrash|p1a: Tentacruel|[from] lockedmove',
    )
    expect(CENSUS_TURNS.at(-1)).toBe('|-damage|p1a: Tentacruel|76/100')
  })
})

/** Each sequence of the scene: a line that opens it, commands its block holds, and its line. */
const SEQUENCES: [string, string[], Gen5Line | undefined][] = [
  ['|-activate|p1a: Politoed|move: Protect', ['SC_MOVE_MSG'], LINE.protectBlocked],
  ['|-singleturn|p2a: Darmanitan|move: Focus Punch', ['SC_EFFECT_BY_POS'], LINE.focusing],
  ['|move|p2a: Darmanitan|Focus Punch', ['SC_MOVE_ANIM', 'SC_OP_SUBTRACT_HP'], undefined],
  [
    '|-damage|p2a: Darmanitan|88/100',
    ['SC_ABILITY_POPUP_IN', 'SC_ABILITY_POPUP_OUT'],
    LINE.ironBarbs,
  ],
  ['|-damage|p2a: Darmanitan|72/100', ['SC_UPDATE_HP_GAUGE'], LINE.rockyHelmet],
  ['|-sidestart|p2: abc2158|Spikes', ['SC_MOVE_ANIM'], LINE.spikesSet],
  ['|-heal|p1a: Ferrothorn|60/100|[from] drain', ['SC_OP_ADD_HP'], LINE.drained],
  ['|-activate|p2a: Starmie|move: Trick', ['SC_OP_SET_ITEM'], LINE.trickSwitched],
  ['|-item|p1a: Scizor|Choice Scarf', ['SC_OP_SET_ITEM'], LINE.itemObtained],
  ['|-heal|p2a: Starmie|58/100|[from] item: Leftovers', ['SC_USE_HELD_ITEM'], undefined],
  ['|-activate|p2a: Starmie|move: Pursuit', ['SC_RECALL_MSG'], undefined],
  ['|move|p1a: Scizor|Pursuit|p2a: Starmie|[from] Pursuit', ['SC_MOVE_ANIM'], undefined],
  ['|-damage|p2a: Blissey|88/100|[from] Spikes', ['SC_SEND_OUT'], LINE.spikesHit],
  ['|-heal|p2a: Blissey|100/100', ['SC_EFFECT_BY_POS', 'SC_OP_ADD_HP'], LINE.hpRestored],
  ['|-damage|p2a: Darmanitan|53/100|[from] Recoil', ['SC_UPDATE_HP_GAUGE'], LINE.recoil],
  ['|-heal|p1a: Tentacruel|85/100|[from] ability: Rain Dish', ['SC_ABILITY_POPUP_IN'], undefined],
  ['|-heal|p1a: Tentacruel|91/100|[from] item: Black Sludge', ['SC_OP_ADD_HP'], LINE.blackSludge],
  ['|-sideend|p2: abc2158|Spikes', ['SC_MOVE_ANIM'], LINE.spikesEnd],
  ['|-heal|p2a: Starmie|74/100', ['SC_EFFECT_BY_POS', 'SC_OP_ADD_HP'], LINE.hpRestored],
  ['|move|p2a: Darmanitan|Thrash|p1a: Tentacruel|[from] lockedmove', ['SC_MOVE_ANIM'], undefined],
]

describe('the census turns as blocks', () => {
  const replay = buildGen5Replay(buildBattleScript(CENSUS), ROOMY, 'gen5ou-1')
  const blockOf = (line: number) => replay.blocks.find((block) => block.lines.includes(line))

  it('give thirty-four blocks, each with commands', () => {
    expect(replay.blocks.map((block) => block.name)).toEqual(
      Array.from({ length: 34 }, (_, i) => `b${String(i + 1)}`),
    )
    expect(replay.blocks.filter((block) => block.commands.length === 0)).toEqual([])
  })

  it.each(SEQUENCES)('play %s in its block', (text, commands, line) => {
    const at = lineOf(text)
    expect(at, text).toBeGreaterThan(0)
    const block = blockOf(at)
    const names = block?.commands.map((one) => one.command) ?? []
    expect(names).toEqual(expect.arrayContaining(commands))
    if (line === undefined) return
    const id = lineId(ROOMY.text, line)
    expect(block?.commands.map((one) => one.message)).toContain(id)
  })

  it('set both items after Trick’s lines, the user’s first', () => {
    const block = blockOf(lineOf('|-activate|p2a: Starmie|move: Trick'))
    const commands = block?.commands.map((one) => one.command) ?? []
    expect(commands.slice(-2)).toEqual(['SC_OP_SET_ITEM', 'SC_OP_SET_ITEM'])
  })

  it('list no unplayed effect: only the rain’s turns, which Black 2 shows nothing for', () => {
    const turn = lineOf('|turn|1')
    // A name the invented room cuts short is the party's row, at a switch-in (#142).
    const listed = replay.fallbacks.filter((one) => one.line >= turn && one.kind !== 'name')
    expect(listed.filter((one) => one.kind === 'unplayed')).toEqual([])
    expect(listed.map((one) => [one.line, one.kind])).toEqual(
      linesOf('|-weather|RainDance|[upkeep]').map((at) => [at, 'line']),
    )
  })
})
