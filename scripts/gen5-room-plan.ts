// What the player does at each menu of a turn in the run in Showdown's battle room (#247, #257):
// five scenes, one per menu. With both screens the first is a pick on Showdown, whose turn 1 the run
// times (#262), and the next three show a move by a tap, a switch by a tap and a move by the keys. In the top screen the picks are
// on Showdown's buttons. A pick that the server's log cannot show, since the Pokémon fainted or
// could not move, plays its scene once more. Pure.

/** `own`: a move on Showdown that stands. `tap`: a move by taps, with the window and the views
 * changed at the menu and while the turn plays. `replaced`: a move among Showdown's own buttons,
 * then a switch by taps in the game. `keys`: a move by the keys. `cancel`: a pick in the game,
 * then a Cancel on Showdown, for the record alone. */
export const ROOM_SCENES = ['own', 'tap', 'replaced', 'keys', 'cancel'] as const

/** `more` is a turn beyond the scenes: a move by taps. */
export type RoomScene = (typeof ROOM_SCENES)[number] | 'more'

/** The scenes in the top screen (scripts/gen5-room-top.ts). `own`: a move on Showdown's button with
 * the frame in sight. `shut`: keys and a tap into the frame, then a move on Showdown. `cancel`: a
 * move, a Cancel and another move. `turn`: to both screens and back at the menu and while the turn
 * plays, with a pick by taps. `swap`: a U-turn or a switch on Showdown. */
export const TOP_SCENES = ['own', 'shut', 'cancel', 'turn', 'swap'] as const

/** `more` is a turn beyond them: a move on Showdown. */
export type TopScene = (typeof TOP_SCENES)[number] | 'more'

interface Script<Scene extends string> {
  readonly scenes: readonly Scene[]
  /** The scene that waits until the player may switch. */
  readonly switching: Scene
  readonly plain: Scene
}

/** How often a scene plays again, and how many plain turns wait for a switch that is possible. */
const TRIES = 2

export class RoomPlan<Scene extends string> {
  private readonly open: Scene[]
  private readonly again = new Map<Scene, number>()
  private readonly script: Script<Scene>
  private waits = 0

  /** `turns` menus: the first scenes, then plain turns. */
  constructor(turns: number, script: Script<Scene>) {
    this.script = script
    this.open = Array.from({ length: turns }, (_, at) => script.scenes[at] ?? script.plain)
  }

  /** The scene at a menu, where `canSwitch` says whether the player may switch; none once all have
   * been played. */
  next(canSwitch: boolean): Scene | undefined {
    const scene = this.open.find((each) => canSwitch || each !== this.script.switching)
    if (scene !== undefined || this.open.length === 0) return scene
    this.waits += 1
    return this.waits > TRIES ? undefined : this.script.plain
  }

  /** `scene` was played; `shown` says whether the server's log could show its pick. */
  played(scene: Scene, shown: boolean): void {
    const at = this.open.indexOf(scene)
    if (at < 0) return
    const tries = this.again.get(scene) ?? 0
    this.again.set(scene, tries + 1)
    if (shown || tries >= TRIES) this.open.splice(at, 1)
  }
}

export const bothPlan = (turns: number) =>
  new RoomPlan<RoomScene>(turns, { scenes: ROOM_SCENES, switching: 'replaced', plain: 'more' })

export const topPlan = (turns: number) =>
  new RoomPlan<TopScene>(turns, { scenes: TOP_SCENES, switching: 'swap', plain: 'more' })
