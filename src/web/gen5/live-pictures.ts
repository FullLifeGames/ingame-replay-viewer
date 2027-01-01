// The picture walk in live play on the Gen 5 page (#273): on the player's press the game shows each
// place that has no picture yet, and the page takes the core's picture of it while its pose stands.
// The walk starts where a change of the scenery may go in with nothing left to play. A press at a
// party list waits for the next turn's menu, since the turn goes on right after that pick. The
// cover with the game's last picture lies over the walk, for the sceneries change several times a
// second. Each place is a run of its own, and the next one waits for the picture. The walk ends with
// its last place, with "Stop", with a scenery that the player chooses, or as soon as the battle
// goes on; then the chosen scenery, or the battle's own, comes back before anything else plays, and
// the cover goes. A walk that ended does not go on by itself.
//
// The core takes one picture after another, so one asked behind a late one would show a later
// frame: a place whose pose comes while another picture is still out goes without.
import type { BackgroundName } from '../../gen5/background.ts'
import { PICK } from '../../gen5/live-plan.ts'
import type { RunReport } from '../../gen5/hook.ts'
import type { LiveBattle } from '../../live/battle.ts'
import type { LiveDeps } from './live-deps.ts'
import { isOutrun, renewed, type Running } from './live-progress.ts'
import {
  asksParty,
  isFree,
  isOver,
  type LiveScenery,
  type SceneryDue,
  type SceneryStanding,
  type SceneryWalk,
  timeOf,
} from './live-scenery.ts'
import { TAKING_PICTURES } from './live-words.ts'

/** Frames a menu stands before the first place goes in: about 25 frames after the opening the game
 * shows the text once more, also in a pose. The runs of the pose waited as long. */
export const MENU_FRAMES = 90
/** As long as a place waits for its picture once its run ended. The slowest one took 0.86 s on the
 * build machine. */
export const PICTURE_WAIT_MS = 2000
/** Places in a row without a picture that end the walk. */
const MISSES = 2
const MS_PER_FRAME = 1000 / 60

/** What the walk reads of the page's live play. */
export interface WalkStanding extends SceneryStanding {
  readonly battle: { readonly battle: Pick<LiveBattle, 'log' | 'request'> }
  /** Whether a round is due: a line to print, new blocks or a menu. */
  readonly due: () => boolean
}

/** The place whose run is in hand or whose picture is on its way. */
interface Place {
  readonly name: BackgroundName
  shot: 'none' | 'asked' | 'came'
  /** Whether the wait for the picture runs. */
  waits: boolean
}

/** Whether the battle has gone on: past the open menu, or with something to play for the idle
 * client. A run other than a change of the scenery goes on too, such as a menu that opens again. */
function goesOn(now: WalkStanding): boolean {
  const { running } = now
  if (isOver(now)) return true
  if (running?.request === undefined) return now.due()
  const { battle } = now.battle
  const plays = running.kind !== 'scenery' && !now.atPick(running)
  return plays || isOutrun(renewed(running, battle), battle)
}

const sleep = (ms: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms)
  })

export class LivePictures {
  private state: SceneryWalk = 'off'
  /** Counts the walks' beginnings and ends, so what a past one waited for is left. */
  private turn = 0
  /** A party list was open since the press. */
  private sawList = false
  /** The cover lies over the game, and the core has given the picture for it. */
  private covered = false
  /** The frame at which the open menu came. */
  private opened = 0
  private ticking = false
  private places: BackgroundName[] = []
  private place: Place | undefined
  private misses = 0
  /** The pictures that the core still owes. */
  private owed = 0
  private readonly deps: Pick<LiveDeps, 'cover' | 'picture' | 'shelf' | 'hook'>
  private readonly scenery: LiveScenery
  /** Has live play take its next step. */
  private readonly step: () => void

  constructor(deps: LivePictures['deps'], scenery: LiveScenery, step: () => void) {
    this.deps = deps
    this.scenery = scenery
    this.step = step
  }

  walk(): SceneryWalk {
    return this.state
  }

  /** Whether the cover of the walk is up, and no press may reach the game. */
  get covers(): boolean {
    return this.state !== 'off' && this.state !== 'asked'
  }

  /** "Take the pictures"; nothing outside a battle that runs, and with every picture there. */
  start(now: SceneryStanding): void {
    const takes = timeOf(now)
    const runs = takes === 'now' || takes === 'after-turn' || takes === 'after-pick'
    if (this.state !== 'off' || !runs || !this.deps.shelf?.missing().length) return
    this.state = 'asked'
    this.sawList = false
  }

  /** "Stop", a chosen scenery, or the battle that goes on: no further place. */
  end(): void {
    if (this.state === 'off' || this.state === 'returning') return
    if (this.state === 'covering') this.deps.cover.lift()
    this.state = this.state === 'on' ? 'returning' : 'off'
    this.place = undefined
    this.turn += 1
  }

  /** The player chose a scenery. A walk that has not begun starts after the change. */
  chosen(): void {
    if (this.state !== 'asked') this.end()
  }

  /** The play stopped, which takes the cover off. */
  cut(): void {
    this.end()
    if (this.state === 'returning') this.leave()
  }

  /** The run in hand begins an `until` step: a menu opened, or a place's pose stands. */
  heard(report: RunReport, running: Running | undefined): void {
    const step = running?.plan.steps[report.step]
    if (running === undefined || step?.kind !== 'until') return
    if (step.name === PICK && running.kind !== 'scenery') this.opened = report.frame
    if (step.name === 'scenery-done') void this.shoot()
  }

  /** Takes the walk on from where the play stands `now`, before its next run is chosen. */
  follow(now: WalkStanding): void {
    if (this.state === 'asked') this.await(now)
    else if (this.state === 'covering' || this.state === 'on') {
      if (goesOn(now)) this.end()
      else if (this.state === 'on') this.shown(now)
      else this.reach(now)
    }
  }

  /** The change of the scenery to queue now: the next place, the way back, or the player's own. */
  due(now: WalkStanding): SceneryDue | undefined {
    if (this.state === 'on') {
      if (this.place !== undefined) return undefined
      const [name] = this.places
      if (name !== undefined) return this.next(name, now)
      this.end()
    }
    return this.state === 'returning' ? this.scenery.back(now) : this.scenery.take(now)
  }

  /** The walk is over once the battle's scenery stands again. */
  settle(now: SceneryStanding): void {
    const { running } = now
    const changes = running?.kind === 'scenery' && !now.atPick(running)
    if (this.state !== 'returning' || changes || !this.scenery.settled) return
    this.deps.cover.lift()
    this.leave()
  }

  private leave(): void {
    this.state = 'off'
    this.deps.shelf?.save()
  }

  /** The press waits until a walk can start. */
  private await(now: WalkStanding): void {
    const { running } = now
    if (isOver(now)) {
      this.end()
      return
    }
    if (running !== undefined && asksParty(running)) this.sawList = true
    const waits = this.sawList && running === undefined
    if (waits || !isFree(now) || !this.scenery.settled || goesOn(now)) return
    this.state = 'covering'
    void this.cover()
  }

  /** Lays the cover over the game. Its picture and ours are one where the cover takes one now; the
   * core owes none once it came. */
  private async cover(): Promise<void> {
    this.covered = false
    this.turn += 1
    const { turn } = this
    const drawn = this.deps.cover.draw(TAKING_PICTURES)
    await Promise.all([drawn, Promise.race([this.picture(), sleep(PICTURE_WAIT_MS)])])
    if (turn !== this.turn) return
    this.covered = true
    this.step()
  }

  /** Under the cover: the places begin once the menu has stood for MENU_FRAMES. */
  private reach({ running }: WalkStanding): void {
    if (!this.covered) return
    const left = running ? this.opened + MENU_FRAMES - this.deps.hook.runReport().frame : 0
    if (left > 0) {
      this.tick(left)
      return
    }
    this.state = 'on'
    this.misses = 0
    this.places = [...(this.deps.shelf?.missing() ?? [])]
  }

  /** Looks again once the game may have run `frames` more. */
  private tick(frames: number): void {
    if (this.ticking) return
    this.ticking = true
    setTimeout(() => {
      this.ticking = false
      this.step()
    }, frames * MS_PER_FRAME)
  }

  private next(name: BackgroundName, now: WalkStanding): SceneryDue | undefined {
    if (!isFree(now)) return undefined
    this.places.shift()
    this.place = { name, shot: 'none', waits: false }
    return this.scenery.pose(name, now)
  }

  /** The place's run ended: its picture came, is on its way, or was not asked for. */
  private shown(now: WalkStanding): void {
    const { place } = this
    if (place === undefined || !isFree(now)) return
    if (place.shot === 'asked') void this.waitFor(place)
    else this.passed(place.shot === 'came')
  }

  private passed(came: boolean): void {
    this.place = undefined
    this.misses = came ? 0 : this.misses + 1
    if (this.misses === MISSES) this.end()
  }

  private async waitFor(place: Place): Promise<void> {
    if (place.waits) return
    place.waits = true
    await sleep(PICTURE_WAIT_MS)
    if (place !== this.place || place.shot !== 'asked') return
    this.passed(false)
    this.step()
  }

  /** Takes the picture of the place whose pose stands, while the core owes none. One that comes
   * after the walk left the place is dropped. */
  private async shoot(): Promise<void> {
    const { place } = this
    if (place?.shot !== 'none' || this.owed > 0) return
    place.shot = 'asked'
    const png = await this.picture()
    if (place !== this.place) return
    place.shot = png === undefined ? 'none' : 'came'
    if (png !== undefined) this.deps.shelf?.keep(place.name, png)
    this.step()
  }

  /** The core's picture now, or undefined where it refuses. */
  private async picture(): Promise<Uint8Array | undefined> {
    this.owed += 1
    try {
      return await this.deps.picture()
    } catch {
      return undefined
    } finally {
      this.owed -= 1
    }
  }
}
