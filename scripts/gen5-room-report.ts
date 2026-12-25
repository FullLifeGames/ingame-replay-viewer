// What the run with the real Black 2 in Showdown's battle room checks (#247), for its report
// (live-room-report.ts).
import { ReportOf } from './live-room-report.ts'

/** Each check by its name, with the sentence the report says. */
export const ROOM_CHECKS = {
  menu: 'the game reaches its first menu in the frame, in the same tab, after one press',
  loads: 'the frame loads its page once per battle',
  tapMove: 'a move by taps stands in the server’s log as made',
  tapSwitch: 'a switch by taps stands in the server’s log as made',
  keyMove: 'a move by the keys stands in the server’s log as made',
  turns: 'each turn plays in the game until its next menu',
  parties: 'at each menu the parties in main RAM are those of the request',
  stressMenu: 'at a menu the frame outlasts two window sizes, another room and Showdown’s view',
  stressTurn: 'while a turn plays the frame outlasts the same',
  ownLine: 'the line above the game says that the player picked on Showdown',
  ownReplaced: 'a tap in the game replaces the pick made on Showdown',
  ownStands: 'a pick on Showdown stands, and no pick of the game goes out',
  sound: 'the game’s sound runs and is not silent',
  kept: 'the browser keeps the game file',
  second:
    'a second battle starts at the press and reaches its first menu, with no question for the file',
  end: 'the game says the end',
  close: '"Close the game" closes it, and Showdown’s view stands as before',
  errors: 'neither window throws an error',
  requests: 'no request leaves the servers of the run',
  store: 'nothing stays in the script manager’s store',
} as const

export type RoomCheck = keyof typeof ROOM_CHECKS

/** The checks a run of `turns` menus wants: a scene that the turns leave out asks for nothing. */
export function wantedChecks(turns: number): RoomCheck[] {
  const from: Partial<Record<RoomCheck, number>> = {
    tapSwitch: 2,
    ownLine: 2,
    ownReplaced: 2,
    keyMove: 3,
    ownStands: 4,
  }
  return (Object.keys(ROOM_CHECKS) as RoomCheck[]).filter((name) => turns >= (from[name] ?? 1))
}

export class RoomReport extends ReportOf<RoomCheck> {
  constructor(say: (line: string) => void) {
    super(ROOM_CHECKS, say)
  }
}
