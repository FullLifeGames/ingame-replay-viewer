// Live play on the Gen 5 page (#177): the add-on hands in each message of the battle's server, and
// the page plays the battle in Black 2 as it arrives. Once the battle reaches turn 1 and the dump
// is picked, the page fixes the start and queues the direct entry before the emulator starts; at
// the battle's first menu it holds the server, and from then on each round plays the new blocks,
// then the menu the request asks for; in a double one menu asks for both Pokémon, and a party list
// for each place to fill (#199). The player's pick there goes out through `choices` with the
// request's ID; a pick with no answer prints why and opens the same menu again. When the Showdown
// tab answers first, the page closes the open menu once the turn plays and hands out nothing; a
// pick in the game before then replaces the tab's choice. The page builds only when the log
// changed (W8-38), and a block it played that a later build changes stops the play by name. A stop
// pauses the game and stands above it too (#185). A battle past turn 1 when the page comes to it
// plays from its newest turn on (live-catch-up.ts, #260). On a press the page takes small pictures of
// the sceneries between two runs (live-pictures.ts, #273). The hook, main RAM, the page's lines and
// the build files come in as parameters.
import type { Protocol } from '@pkmn/protocol'

import type { Bw2Numbers } from '../../gen5/bw2-numbers.ts'
import type { RunReport } from '../../gen5/hook.ts'
import { nearClientAt } from '../../gen5/jump-run.ts'
import { liveAnswer, menuOf } from '../../gen5/live-round.ts'
import type { LiveBattle } from '../../live/battle.ts'
import type { LiveChoice } from '../../live/choice.ts'
import type { PickPlace } from '../../live/own-pick.ts'
import { AboveGame } from './live-above.ts'
import { LiveCatchUp } from './live-catch-up.ts'
import type { LiveDeps } from './live-deps.ts'
import { LiveFollow } from './live-follow.ts'
import { type Files, LiveLoad } from './live-load.ts'
import { isAtPick, isOutrun, renewed, type Running, waitsForPick } from './live-progress.ts'
import {
  errorLine,
  LATE_LINE,
  LIVE_ENDED,
  LIVE_PLAYING,
  playingLine,
  refusalLine,
  showdownLine,
  stopLine,
  UNREAD_LINE,
} from './live-words.ts'
import { LivePictures } from './live-pictures.ts'
import { LiveList } from './live-rows.ts'
import { LiveRuns } from './live-runs.ts'
import { LiveScenery } from './live-scenery.ts'

export class LivePlayer {
  readonly battle: LiveFollow
  readonly choices: LiveChoice[] = []
  stopped: string | undefined
  ended = false
  begun = false
  /** Whether the battle's first menu opened, or a run past the entry closed it. */
  private menuCame = false
  running: Running | undefined
  readonly scenery: LiveScenery
  readonly pictures: LivePictures
  private print: string | undefined
  private answeredRqid: number | undefined
  private readonly loading: LiveLoad
  private readonly above: AboveGame
  private readonly list: LiveList
  private readonly runs: LiveRuns
  private readonly late: LiveCatchUp
  private readonly deps: LiveDeps

  constructor(deps: LiveDeps) {
    this.deps = deps
    this.battle = new LiveFollow(deps.kept)
    this.scenery = new LiveScenery(deps.scenery)
    this.pictures = new LivePictures(deps, this.scenery, () => {
      this.step()
    })
    this.loading = new LiveLoad(deps, this.scenery)
    this.above = new AboveGame(deps.above, () => ({
      open: this.battle.battle.request?.rqid,
      handed: this.answeredRqid,
      waitsOnly: !this.begun || this.battle.battle.request?.requestType === 'team',
      way: this.way(),
    }))
    this.list = new LiveList(deps.notShown)
    this.runs = new LiveRuns(this.battle, deps)
    this.late = new LiveCatchUp(this.battle, deps)
    deps.hook.onRunEnd((report) => {
      this.onRunEnd(report)
    })
    // A round reaches its menu with no message: the battle may have moved on while its blocks
    // played, so the menu closes as soon as it opens.
    deps.hook.onUntil((report) => {
      this.list.at(report.step)
      this.pictures.heard(report, this.running)
      this.step()
    })
  }

  get files(): Files | undefined {
    return this.loading.files
  }

  /** The turn the game catches up to, until it stands there. */
  get going(): number | undefined {
    return this.late.going
  }

  get preview(): boolean {
    return this.loading.preview
  }

  /** Why Black 2 is not at the battle yet: it catches up, or it starts. */
  private way() {
    if (this.going !== undefined) return 'catching'
    return this.begun && !this.menuCame ? 'starting' : undefined
  }

  async load(): Promise<boolean> {
    const problem = await this.loading.loadFiles()
    if (problem !== undefined) return this.stop(problem)
    this.rebuild()
    return this.stopped === undefined
  }

  /** A stop's line stays over the refusal of a file picked after it, and over the next pick. */
  refused(sentence: string): void {
    if (this.stopped === undefined) this.loading.refused(sentence)
  }

  picked(launch: () => void): void {
    if (this.stopped === undefined) this.loading.picked(launch)
    this.step()
  }

  receive(room: string, text: string): void {
    if (this.stopped !== undefined) return
    const asked = this.battle.battle.request?.rqid
    this.battle.receive(room, text)
    const { error } = this.battle.battle
    if (error !== undefined && text.split('\n').includes(`|error|${error}`)) {
      // Showdown said itself why it refused a pick made on its own buttons (#257).
      if (this.answeredRqid !== undefined && this.answeredRqid === asked) {
        this.print = showdownLine(error)
        this.answeredRqid = undefined
      }
    }
    this.follow()
  }

  /** The battle a reloaded Showdown tab sent again: a log that adds nothing leaves the open menu
   * open, and one that changes a played block stops the play by name. */
  rejoin(room: string, battle: LiveBattle): void {
    if (this.stopped !== undefined) return
    this.battle.rejoin(room, battle)
    this.follow()
  }

  /** Showdown sent a message that the page cannot read: the game's part ends here (#262). */
  unread(): void {
    if (this.stopped === undefined) this.stop(UNREAD_LINE)
  }

  /** The request that a pick on Showdown answers, or none; the open menu stays as it is. */
  own(request: number | undefined, place?: PickPlace): void {
    this.above.own(request, place)
  }

  /** The request whose pick the player took back on Showdown, or none. The game's menu stays closed:
   * Showdown may refuse the Cancel, and then the pick stands. */
  undone(request: number | undefined): void {
    this.above.undone(request)
  }

  /** Builds again where the last message changed the log or settled it, then takes the next step. */
  private follow(): void {
    this.rebuild()
    this.step()
  }

  /** Builds the battle again once the build files are there. */
  private rebuild(): void {
    const { files } = this
    if (files === undefined || this.stopped !== undefined) return
    this.guarded(() => {
      this.battle.follow(files.numbers)
      this.late.moved()
    })
  }

  /** `run`, or the stop with its sentence when it throws. */
  private guarded(run: () => void): void {
    try {
      run()
    } catch (error) {
      this.stop(errorLine(error))
    }
  }

  private stop(sentence: string): false {
    this.stopped = sentence
    this.list.keep()
    this.pictures.cut()
    this.late.stop()
    this.deps.halt()
    this.above.stopped(sentence)
    this.deps.say(sentence)
    return false
  }

  /** The player chose a scenery: it goes in as soon as live-scenery.ts takes it. */
  choose(name: Parameters<LiveScenery['choose']>[0]): void {
    this.scenery.choose(name)
    this.pictures.chosen()
    this.step()
  }

  /** "Take the pictures": the walk begins as soon as live-pictures.ts lets it. */
  takePictures(): void {
    this.pictures.start(this)
    this.step()
  }

  /** "Stop": the battle's scenery comes back, and the pictures taken stay. */
  leavePictures(): void {
    this.pictures.end()
    this.step()
  }

  private queue(running: Running): void {
    this.running = running
    // A change of the scenery leaves the line above the game as it is.
    if (running.kind !== 'scenery') this.above.clear()
    this.list.queued(running, this.battle)
    this.deps.hook.queueRun(running.plan)
  }

  /** The next step of the play; a throw in it stops the page like any other (#185). */
  private step(): void {
    this.guarded(() => {
      this.advance()
      this.pictures.settle(this)
    })
    const { running } = this
    if (running?.request && this.atPick(running)) this.menuCame = true
    this.above.waits(waitsForPick(this))
  }

  private advance(): void {
    const { files, running } = this
    const { battle } = this.battle
    if (this.stopped !== undefined || files === undefined) return
    this.pictures.follow(this)
    if (!this.begun) this.begin()
    else if (running && this.atPick(renewed(running, battle)) && isOutrun(running, battle)) {
      this.queue(this.runs.close(files.numbers))
    } else if (!this.change(files) && running === undefined) this.next(files)
  }

  /** Queues the change of the scenery that is due now; false where none is. */
  private change(files: Files): boolean {
    const due = this.pictures.due(this)
    if (due === undefined) return false
    this.queue(this.runs.scenery(files, due, this.deps.disc()))
    return true
  }

  private begin(): void {
    const entry = this.loading.entry(this.battle)
    if (entry === undefined) return
    this.queue(entry)
    this.begun = true
    this.loading.start()
    this.late.entered()
  }

  /** Whether the run waits for the player's pick at its menu. */
  atPick = (running: Running): boolean => isAtPick(running, this.deps.hook.runReport())

  /** Whether a round is due. */
  due = (): boolean => this.runs.due(this.print, this.answeredRqid)

  /** The run to the newest turn of a battle the page came late to, else a round; either begins with
   * the foes that join (#269). */
  private next({ numbers }: Files): void {
    const run =
      this.late.run(numbers, this.runs.adapter) ??
      this.runs.round(numbers, this.print, this.answeredRqid)
    if (run === undefined) {
      this.checkEnd()
      return
    }
    this.queue(this.runs.joined(numbers, run))
    if (run.kind !== 'round') return
    this.deps.say(playingLine(this.print))
    this.print = undefined
  }

  private checkEnd(): void {
    if (this.ended || !this.battle.ended()) return
    this.ended = true
    this.above.clear()
    this.list.ended(this.battle)
    this.deps.say(LIVE_ENDED)
  }

  private onRunEnd(report: RunReport): void {
    const { running, files } = this
    this.running = undefined
    if (running === undefined || files === undefined || this.stopped !== undefined) return
    if (report.status === 'failed') {
      this.stop(stopLine(String(report.failed)))
      return
    }
    this.list.at(Number.POSITIVE_INFINITY)
    this.guarded(() => {
      this.ran(running, files)
    })
    this.step()
  }

  private ran(running: Running, { numbers }: Files): void {
    if (running.kind === 'entry') {
      this.held(running, numbers)
      return
    }
    this.menuCame = true
    // The client's actions come from the answers to the page's menus alone: a block's answer
    // points at another of the client's words.
    if (running.kind === 'close' || running.request !== undefined) this.runs.answered(numbers)
    if (running.kind === 'catch-up') this.late.arrived()
    // A round's menu, or the one that a change of the scenery took over.
    if (running.request !== undefined) this.answer(numbers, running.request)
  }

  /** The entry stands at the battle's first menu. When the battle moved on meanwhile, or the player
   * picks outside the game, the hold closes that menu at once. */
  private held(entry: Running, numbers: Bw2Numbers): void {
    const client = nearClientAt(this.deps.mainRam(), numbers, this.battle.style())
    this.late.held(client)
    // The line of the start would stay over the first menu (#185).
    if (this.going === undefined) this.deps.say(LIVE_PLAYING)
    const closes = isOutrun(entry, this.battle.battle) || this.deps.picksElsewhere?.() === true
    this.queue(this.runs.hold(numbers, entry, { client, closes }))
  }

  /** Reads the player's picks and hands out their answer, or prints why they have none and opens the
   * same menu again. */
  private answer(numbers: Bw2Numbers, request: Protocol.Request): void {
    const answer = liveAnswer(request, this.runs.picks(numbers), this.battle.side(numbers))
    if ('choice' in answer) {
      const choice = { press: this.choices.length + 1, choice: answer.choice }
      this.choices.push(choice)
      this.answeredRqid = request.rqid
      this.above.picked(choice.press)
      this.deps.chose?.(choice)
      return
    }
    const place = this.battle.style() === 'double' ? answer.place : undefined
    const print = refusalLine(answer.reason, place, menuOf(request) === 'turn')
    this.queue(this.runs.again(numbers, request, print))
  }

  answered(press: number, refusal?: string): void {
    if (this.stopped !== undefined || press !== this.choices.length) return
    if (refusal === undefined) {
      this.above.sent(press)
      return
    }
    this.above.clear()
    if (refusal === 'late') {
      this.print = LATE_LINE
      this.deps.say(LATE_LINE)
    } else this.answeredRqid = undefined
    this.step()
  }
}
