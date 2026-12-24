// What the player does at each menu of a turn in the run in Showdown's battle room (#247): five
// scenes, one per menu, in an order where the first three alone show a move by a tap, a switch by a
// tap and a move by the keys. A pick that the server's log cannot show, since the Pokémon fainted or
// could not move, plays its scene once more. Pure.

/** `tap`: a move by taps, with the window and the views changed at the menu and while the turn
 * plays. `replaced`: a move among Showdown's own buttons, then a switch by taps in the game. `keys`:
 * a move by the keys. `own`: a move on Showdown that stands. `cancel`: a pick in the game, then a
 * Cancel on Showdown, for the record alone. */
export const ROOM_SCENES = ['tap', 'replaced', 'keys', 'own', 'cancel'] as const

/** `more` is a turn beyond the scenes: a move by taps. */
export type RoomScene = (typeof ROOM_SCENES)[number] | 'more'

/** How often a scene plays again, and how many plain turns wait for a switch that is possible. */
const TRIES = 2

export class RoomPlan {
  private readonly open: RoomScene[]
  private readonly again = new Map<RoomScene, number>()
  private waits = 0

  /** `turns` menus: the first scenes, then plain turns. */
  constructor(turns: number) {
    this.open = Array.from({ length: turns }, (_, at) => ROOM_SCENES[at] ?? 'more')
  }

  /** The scene at a menu, where `canSwitch` says whether the player may switch; none once all have
   * been played. */
  next(canSwitch: boolean): RoomScene | undefined {
    const scene = this.open.find((each) => canSwitch || each !== 'replaced')
    if (scene !== undefined || this.open.length === 0) return scene
    this.waits += 1
    return this.waits > TRIES ? undefined : 'more'
  }

  /** `scene` was played; `shown` says whether the server's log could show its pick. */
  played(scene: RoomScene, shown: boolean): void {
    const at = this.open.indexOf(scene)
    if (at < 0) return
    const tries = this.again.get(scene) ?? 0
    this.again.set(scene, tries + 1)
    if (shown || tries >= TRIES) this.open.splice(at, 1)
  }
}
