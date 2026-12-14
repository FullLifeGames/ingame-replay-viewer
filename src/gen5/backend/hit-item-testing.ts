// Helpers for the specs of the items around a hit (#202): what the whole writer plays for a short
// log after `|turn|1`, in order, and the commands of a held item, on the invented numbers of
// REPLAY_NUMBERS.
import { DOUBLES_NEXT, doublesScriptOf } from '../../script/testing.ts'
import type { BattleScript } from '../../script/events.ts'
import type { ServerCommand } from '../server-cmd.ts'
import { cmd, effectScript, FIRST } from './effect-testing.ts'
import { type Gen5Line, lineId } from './lines.ts'
import { gen5Item } from './names.ts'
import { buildGen5Replay } from './replay.ts'
import { REPLAY_NUMBERS as NUMBERS } from './replay.fixtures.ts'

/** The command that shows a held item used. */
export const NAMES = { used: 'SC_USE_HELD_ITEM' }

/** A line of the game with its arguments. */
export const said = (line: Gen5Line, ...args: number[]): ServerCommand => ({
  command: line.bank === 'set' ? 'SC_MSG_SET' : 'SC_MSG_STD',
  message: lineId(NUMBERS.text, line),
  args,
})

export const used = (monId: number): ServerCommand => cmd(NAMES.used, monId)

/** The item `name` of `monId` used up. */
export const gone = (monId: number, name: string): ServerCommand[] => [
  cmd('SC_OP_SET_ITEM', monId, NUMBERS.pkm.items.ITEM_NONE ?? Number.NaN),
  cmd('SC_OP_CONSUME_ITEM', monId, gen5Item(name)),
]

/** The commands of `script`'s blocks in order, the lines they show and those listed as unplayed,
 * each line counted from `from`. */
function playedFrom(script: BattleScript, from: number) {
  const { blocks, fallbacks } = buildGen5Replay(script, NUMBERS, 'short')
  const lines = blocks.flatMap((block) => block.lines).map((line) => line - from)
  return {
    commands: blocks.flatMap((block) => block.commands),
    lines: [...new Set(lines)],
    unplayed: fallbacks.flatMap((one) => (one.kind === 'unplayed' ? [one.line - from] : [])),
  }
}

/** What the writer plays for `log`, the lines after `|turn|1` of a single (`simulated`). */
export const singlePlayed = (log: readonly string[]) => playedFrom(effectScript(...log), FIRST)

/** The same for a double of Dugtrio (40) and Skarmory (41) against Tyranitar (10) and Zapdos
 * (11). */
export const doublePlayed = (...lines: string[]) =>
  playedFrom(doublesScriptOf('|turn|1', ...lines), DOUBLES_NEXT + 1)
