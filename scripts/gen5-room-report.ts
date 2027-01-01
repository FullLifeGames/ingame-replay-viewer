// What the run with the real Black 2 in Showdown's battle room checks (#247, #257), for its report
// (live-room-report.ts).
import { coreWords } from '../src/gen5/figures.ts'
import type { RoomOptions } from './gen5-room-options.ts'
import { TOP_SCENES } from './gen5-room-plan.ts'
import { RELOAD_CHECKS } from './live-room-reload.ts'
import { ReportOf } from './live-room-report.ts'

/** Each check by its name, with the sentence the report says. */
export const ROOM_CHECKS = {
  menu: 'the game reaches its first menu in the frame, in the same tab, after one press',
  core: 'the game runs on the core the page was built with',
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
  turnStart:
    'turn 1 runs within 90 frames of the game after the second pick, made 15 s or more after the menu',
  topDouble: 'in a double both Pokémon picked on Showdown stand in the log',
  bothAndBack:
    'to both screens and back at a menu and while a turn plays, the same page, and the taps picked',
  fullScreen:
    'full screen from the top screen shows both screens beside each other over the whole page, ' +
    'and the top screen comes back after it',
  ...RELOAD_CHECKS,
  lowGrown:
    'while a turn plays a low window grows, and at no frame of the browser’s does ours lie over ' +
    'a button of Showdown',
  lowFlash: 'after the press in a low window the frame does not show before the game stands',
  lowWords: 'on the way the button over the scene says in a second line that Black 2 catches up',
  lowLine: 'at the turn the bar says that the pick made on Showdown stands, in both views',
  lowList: 'the bar shows the button of the list where the list has a row, and there alone',
  lowPicked: 'the turn plays the pick made on Showdown before the reload',
  lowBoth: 'in the old client’s low window both screens show, with no choice of views',
  lowGame: 'a pick by taps in that window stands in the server’s log',
  largeGrown:
    'the frame stands larger, with the top screen at three of the screen’s pixels to each of the ' +
    'game’s, and no button of Showdown under it',
  largeCanvas: 'read from the canvas, every block of 3 x 3 pixels of the picture holds one colour',
  largeScreen: 'so does every block on a screenshot of the page',
  largeSpeed:
    'at one menu the core’s time a frame differs by under 7 % between the larger picture and the ' +
    'smaller one',
  heldKo: 'at a held knock-out the server’s log shows the faint, and Blue is asked',
  heldWords: 'the line of the wait comes once the turn has played, and stands',
  heldNext: 'Blue picks, Red’s next menu opens and the line is gone',
  foes: 'at each menu the foe’s Pokémon in main RAM are those Blue’s client holds',
  words:
    'the text of the frame’s page holds neither a call to pick a lead nor the placeholder species',
  reloadWords: 'on the way the bar says that Black 2 catches up, and the cover names the turn',
  reloadSilent: 'under the cover the game is silent',
  reloadGame: 'with both screens a pick by taps in the game stands in the server’s log',
  reloadTop:
    'in the top screen a pick on Showdown’s button stands in the log, and the game hands out none',
  sceneryNew: 'a picked file starts with no picture, whatever an older one left behind',
  sceneryChange: 'a scenery chosen at a menu stands, with the battle as it was',
  sceneryWalk: 'a whole walk keeps a picture of each place, no two alike, each on its tile',
  sceneryUnchanged: 'a whole walk leaves the battle as it was',
  sceneryLift: 'after the walk the game runs at its own speed, with sound',
  sceneryPick: 'a scenery chosen right after the pick of U-turn stands, and the pick plays',
  sceneryList: 'one chosen at U-turn’s party list waits until that pick is answered',
  sceneryAir: 'one chosen with a foe in the air stands, with the battle as it was',
  scenerySame: 'at each menu the game holds the battle that Showdown shows',
  scenerySecond: 'the next battle starts in the chosen scenery with every picture, and no walk',
  sceneryForget: 'with the game file forgotten no picture stays, and a walk keeps none',
  sceneryStop: '"Stop" ends the walk, and the battle’s scenery is back before the cover goes',
  sceneryBack: 'a walk whose page gets no animation frame for 5 s misses one place at most',
  sceneryAlone: 'while the other player thinks, a pick on Showdown leaves the walk on',
  sceneryCut: 'the turn ends the walk and plays in the battle’s scenery',
  sceneryEnd: 'the battle’s last message ends the walk',
} as const

/** What the page's figures line says of its core, against the core the page was built with: a frame
 * that fell back to EmulatorJS's published one plays on in silence (#266). */
export function ranCore(figures: string, own: boolean): { ok: boolean; saw: string } {
  const saw = figures.split('; ').find((part) => /^(no core yet|.* core, .* build)$/.test(part))
  const wanted = coreWords({ kind: 'plain', builder: own ? 'own' : 'emulatorjs' })
  return { ok: saw === wanted, saw: `${saw ?? 'no word of a core'}; the page holds ${wanted}` }
}

export type RoomCheck = keyof typeof ROOM_CHECKS

/** A check and the fewest turns that can show it; 1 without a number. */
type Wanted = Partial<Record<RoomCheck, number>>

const ALWAYS: readonly RoomCheck[] = [
  'menu',
  'core',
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
  ownStands: 1,
  ownLine: 1,
  turnStart: 1,
  tapMove: 2,
  tapSwitch: 3,
  ownReplaced: 3,
  keyMove: 4,
  stressMenu: 2,
  stressTurn: 2,
}

const TOP: Wanted = {
  ...SECOND,
  topPlace: 1,
  topMove: 1,
  turnStart: 1,
  topShut: 2,
  topCancel: 3,
  bothAndBack: 4,
  fullScreen: 4,
  topSwitch: 5,
  // The run that plays every scene plays on until the player's Pokémon fainted.
  topForced: TOP_SCENES.length,
}

const DOUBLE: Wanted = { topPlace: 1, topDouble: 1, turnStart: 1 }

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

/** A whole Random Battle's, beside what every run shows. */
const WHOLE: Wanted = { foes: 1, words: 1 }

const HELD: Wanted = { topPlace: 1, heldKo: 1, heldWords: 1, heldNext: 1 }

/** A low window's, by Showdown's client (#270). */
const LOW_NEW: Wanted = {
  lowGrown: 1,
  lowFlash: 1,
  lowWords: 1,
  lowLine: 1,
  lowList: 1,
  lowPicked: 1,
}
const LOW_OLD: Wanted = { lowBoth: 1, lowGame: 1 }

/** The larger frame's, at its first menu (#268); the speed at a pixel ratio of 1 alone. */
const LARGE: Wanted = { largeGrown: 1, largeCanvas: 1, largeScreen: 1 }

/** The sceneries' (#273): what a single and a double both show, and a single's own. */
const SCENERY: Wanted = {
  sceneryNew: 1,
  sceneryChange: 1,
  sceneryUnchanged: 1,
  scenerySame: 1,
  sceneryForget: 1,
  sceneryCut: 1,
}
const SCENERY_SINGLE: Wanted = {
  ...SCENERY,
  sceneryWalk: 1,
  sceneryLift: 1,
  sceneryPick: 1,
  sceneryList: 1,
  sceneryAir: 1,
  scenerySecond: 1,
  sceneryStop: 1,
  sceneryBack: 1,
  sceneryAlone: 1,
  sceneryEnd: 1,
}

/** What a run that makes no pick never comes to. */
const PICKS: ReadonlySet<RoomCheck> = new Set(['turns', 'parties'])

type Played = Pick<RoomOptions, 'turns' | 'view' | 'format' | 'reload'> &
  Partial<Pick<RoomOptions, 'held' | 'whole' | 'low' | 'client' | 'large' | 'ratio' | 'scenery'>>

const largeTable = ({ ratio = 1 }: Played): Wanted =>
  ratio === 1 ? { ...LARGE, largeSpeed: 1 } : LARGE

/** The table of a run that plays its own scenes alone. */
function ownTable(options: Played): Wanted | undefined {
  const { format, held, whole, low, client, large, scenery } = options
  if (large === true) return largeTable(options)
  if (low === true) return client === 'old' ? LOW_OLD : LOW_NEW
  if (held === true) return HELD
  if (whole === true) return WHOLE
  if (scenery !== true) return undefined
  return format === 'gen5ou' ? SCENERY_SINGLE : SCENERY
}

const tableOf = (options: Played): Wanted => {
  const { view, format, reload } = options
  const own = ownTable(options)
  if (own !== undefined) return own
  if (reload !== undefined) {
    return format === 'gen5randombattle' ? { ...RELOAD, ...WHOLE } : RELOAD
  }
  if (view === 'both') return BOTH
  return format === 'gen5ou' ? TOP : DOUBLE
}

/** The checks a run of these options wants: a scene that the turns leave out asks for nothing. */
export function wantedChecks(options: Played): RoomCheck[] {
  const scenes = Object.entries(tableOf(options)) as [RoomCheck, number][]
  const always = options.large === true ? ALWAYS.filter((name) => !PICKS.has(name)) : ALWAYS
  return [...always, ...scenes.flatMap(([name, from]) => (options.turns >= from ? [name] : []))]
}

export class RoomReport extends ReportOf<RoomCheck> {
  constructor(say: (line: string) => void) {
    super(ROOM_CHECKS, say)
  }
}
