// Helpers for the specs of the switches' sequences (#108, #142): the commands the writer gives
// one event of a short log on REPLAY_NUMBERS. The invented battle: Alice's client 3 holds Dugtrio,
// mon ID 40, at position 0; Bob's client 2 holds Tyranitar, mon ID 10, at position 1. Each side's
// Pokémon take the mon IDs of their party slots in the order of their first switch-in: Alice's
// Skarmory is 41, Bob's 11. Line NEXT is `|turn|1`.
import { NEXT, scriptOf } from '../../script/testing.ts'
import type { ServerCommand } from '../server-cmd.ts'
import { GEN5_LINES, lineId } from './lines.ts'
import { writeScript } from './moves.ts'
import { REPLAY_NUMBERS as NUMBERS } from './replay.fixtures.ts'
import { SHOW_LINE } from './switch-out.ts'

export const NEAR = { client: 3, pos: 0 }
export const FAR = { client: 2, pos: 1 }
export const { switchOut: SWITCH_OUT, drag: DRAG } = NUMBERS.flow.switchEffects

/** A number of the fixture's records by its name, which the spec needs. */
export function known(value: number | undefined, name: string): number {
  if (value === undefined) throw new Error(`the fixture has no ${name}`)
  return value
}

export const cmd = (command: string, ...args: number[]): ServerCommand => ({ command, args })

/** SC_MSG_SET of the line `line` with `args`. */
export const said = (line: keyof typeof GEN5_LINES, ...args: number[]): ServerCommand => ({
  command: 'SC_MSG_SET',
  message: lineId(NUMBERS.text, GEN5_LINES[line]),
  args,
})

/** ServerDisplay_RecallMessage, then ServerControl_SwitchOutCore. */
export const recall = (side: typeof NEAR, monId: number) => [
  cmd('SC_RECALL_MSG', side.client, monId),
  cmd('SC_RECALL', side.pos, SWITCH_OUT),
  cmd('SC_OP_CLEAR_FOR_SWITCH', monId),
]

/** ServerControl_SwitchInFillSlot: ServerControl_SwitchInCore's commands, then SC_SEND_OUT. */
export const sendIn = (side: typeof NEAR, slot: number, turn: number, show = SHOW_LINE) => [
  cmd('SC_OP_SETUP_ILLUSION', side.client),
  cmd('SC_OP_SEND_IN', side.client, 0, slot, turn),
  cmd('SC_SEND_OUT', side.client, 0, slot, show),
]

/** What the short log `|turn|1` and `lines` writes for the event of log line `NEXT + at`, and
 * the writer's fallbacks. */
export function writtenAt(at: number, ...lines: string[]) {
  const { actions, fallbacks } = writeScript(scriptOf('|turn|1', ...lines), NUMBERS)
  const commands = actions
    .flat()
    .flatMap((event) => (event.line === NEXT + at ? event.commands : []))
  return { commands, fallbacks }
}

export const SKARMORY_IN = '|switch|p1a: Skarmory|Skarmory, M|100/100'
