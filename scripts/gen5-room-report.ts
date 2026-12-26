// What the run with the real Black 2 in Showdown's battle room checks (#247, #257), for its report
// (live-room-report.ts).
import type { RoomOptions } from './gen5-room-options.ts'
import { TOP_SCENES } from './gen5-room-plan.ts'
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
  stands: 'in a wide window both screens stand beside each other, and "Stacked" moves them below',
  secondView: 'the second battle opens in the view and stand the first was left in',
  topPlace: 'in the top screen no button of Showdown lies under the frame, at each window size',
  topShut: 'keys and a tap in the frame make no pick while the top screen shows',
  topMove:
    'a move on Showdown’s button with the frame in sight stands, and no pick of the game goes out',
  topCancel: 'a Cancel on Showdown and another move stand in the log',
  topForced: 'a Pokémon sent in on Showdown where the game asks for one stands in the log',
  topSwitch: 'a switch or a U-turn on Showdown plays',
  topStart: 'turn 1 runs within 3 s of the second pick, made 15 s or more after the menu',
  topDouble: 'in a double both Pokémon picked on Showdown stand in the log',
  bothAndBack:
    'to both screens and back at a menu and while a turn plays, the same page, and the taps picked',
  fullScreen:
    'full screen from the top screen shows both screens beside each other over the whole page, ' +
    'and the top screen comes back after it',
  reloadButton:
    'after a reload of Showdown’s tab the button stands at the turn’s menu, and its press starts ' +
    'the game with no question for the file',
  reloadStands: 'the game comes to the battle’s turn, in this time from the press',
  reloadWords: 'on the way the bar says that Black 2 catches up, and the cover names the turn',
  reloadSilent: 'under the cover the game is silent',
  reloadBack: 'at the turn the sound is back',
  reloadPick:
    'on the way a pick on Showdown’s own buttons takes the click and stands in the server’s log',
  reloadParties: 'at the next two menus the game’s party is that of the request',
  reloadGame: 'with both screens a pick by taps in the game stands in the server’s log',
  reloadTop:
    'in the top screen a pick on Showdown’s button stands in the log, and the game hands out none',
} as const

export type RoomCheck = keyof typeof ROOM_CHECKS

/** A check and the fewest turns that can show it; 1 without a number. */
type Wanted = Partial<Record<RoomCheck, number>>

const ALWAYS: readonly RoomCheck[] = [
  'menu',
  'loads',
  'turns',
  'parties',
  'sound',
  'kept',
  'end',
  'close',
  'errors',
  'requests',
  'store',
]

/** What the run with a second battle shows beside that. */
const SECOND: Wanted = { second: 1, secondView: 1 }

const BOTH: Wanted = {
  ...SECOND,
  stands: 1,
  tapMove: 1,
  tapSwitch: 2,
  keyMove: 3,
  ownStands: 4,
  ownLine: 2,
  ownReplaced: 2,
  stressMenu: 1,
  stressTurn: 1,
}

const TOP: Wanted = {
  ...SECOND,
  topPlace: 1,
  topMove: 1,
  topStart: 1,
  topShut: 2,
  topCancel: 3,
  bothAndBack: 4,
  fullScreen: 4,
  topSwitch: 5,
  // The run that plays every scene plays on until the player's Pokémon fainted.
  topForced: TOP_SCENES.length,
}

const DOUBLE: Wanted = { topPlace: 1, topDouble: 1, topStart: 1 }

const RELOAD: Wanted = {
  reloadButton: 1,
  reloadStands: 1,
  reloadWords: 1,
  reloadSilent: 1,
  reloadBack: 1,
  reloadPick: 1,
  reloadParties: 1,
  reloadGame: 1,
  reloadTop: 1,
}

type Played = Pick<RoomOptions, 'turns' | 'view' | 'format' | 'reload'>

const tableOf = ({ view, format, reload }: Played): Wanted => {
  if (reload !== undefined) return RELOAD
  if (view === 'both') return BOTH
  return format === 'gen5ou' ? TOP : DOUBLE
}

/** The checks a run of these options wants: a scene that the turns leave out asks for nothing. */
export function wantedChecks(options: Played): RoomCheck[] {
  const scenes = Object.entries(tableOf(options)) as [RoomCheck, number][]
  return [...ALWAYS, ...scenes.flatMap(([name, from]) => (options.turns >= from ? [name] : []))]
}

export class RoomReport extends ReportOf<RoomCheck> {
  constructor(say: (line: string) => void) {
    super(ROOM_CHECKS, say)
  }
}
