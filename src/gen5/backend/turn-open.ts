// A turn whose first commands hold no line (#142, plan D3). BtlServerFlow_RunTurn builds the
// action order and runs it with nothing before the first action, so the window keeps the line it
// showed last until a command writes a new one or hides it (BattleClient_ScHideMsgWindow). When a
// turn opens with an effect and no line, as Custap Berry's eaten berry does, that stale line
// would stand under the effect; the server sends SC_HIDE_MSG_WINDOW at ServerControl_TurnCheck,
// BattleHandler_EffectAtPos and BattleHandler_RemoveMessageWindow alone, and the turn's opening
// takes the turn check's command with its argument.
import type { ServerCommand } from '../server-cmd.ts'

/** The commands that write a line or hide the window, besides every command with a message. */
const LINE_COMMANDS: ReadonlySet<string> = new Set([
  'SC_MOVE_MSG',
  'SC_RECALL_MSG',
  'SC_HIDE_MSG_WINDOW',
])

/** Whether `command` writes a line into the window or hides it. */
function holdsLine(command: ServerCommand): boolean {
  return command.message !== undefined || LINE_COMMANDS.has(command.command)
}

/** A turn's first commands, opened with ServerControl_TurnCheck's SC_HIDE_MSG_WINDOW when the
 * first of them holds no line. */
export function turnOpening(commands: readonly ServerCommand[], hideWindow: number) {
  const [first] = commands
  if (first === undefined || holdsLine(first)) return [...commands]
  return [{ command: 'SC_HIDE_MSG_WINDOW', args: [hideWindow] }, ...commands]
}
