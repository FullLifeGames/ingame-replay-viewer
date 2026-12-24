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
// pauses the game and stands above it too (#185). The hook, main RAM, the page's lines and the
// build files come in as parameters.
import type { Protocol } from '@pkmn/protocol'

import type { Bw2Numbers } from '../../gen5/bw2-numbers.ts'
import type { Gen5Hook, LiveHook, RunReport } from '../../gen5/hook.ts'
import { firstPresses } from '../../gen5/live-first.ts'
import { closeRun, firstCloseRun, holdRun, pickStep, roundRun } from '../../gen5/live-plan.ts'
import { forcedPlaces, liveAnswer, menuOf, ppCommands } from '../../gen5/live-round.ts'
import { answerAt, fillPositions, readPicks } from '../../gen5/menu.ts'
import type { ReadRam } from '../../gen5/ram-check.ts'
import { playerAdapter } from '../../gen5/replay-run.ts'
import type { LiveBattle } from '../../live/battle.ts'
import type { LiveChoice } from '../../live/choice.ts'
import type { NotShownList } from '../not-shown-parts.ts'
import type { Words } from '../live/room-words.ts'
import { AboveGame } from './live-above.ts'
import { LiveFollow } from './live-follow.ts'
import { type Files, LiveLoad, type LoadDeps } from './live-load.ts'
import { progressOf, type Running } from './live-progress.ts'
import {
  errorLine,
  LATE_LINE,
  LIVE_ENDED,
  LIVE_PLAYING,
  refusalLine,
  showdownLine,
  stopLine,
} from './live-words.ts'
import { LiveList } from './live-rows.ts'

export interface LiveDeps extends LoadDeps {
  hook: Pick<Gen5Hook, 'queueRun' | 'runReport'> & {
    onRunEnd: (listener: (report: RunReport) => void) => void
    /** Hears each `until` step of the run in hand as it begins: the pick's wait among them. */
    onUntil: (listener: (report: RunReport) => void) => void
  }
  read: ReadRam
  /** Writes the line directly above the game; '' takes it off. */
  above: (line: string) => void
  /** Writes the list of what Black 2 leaves out beside the game, which grows (#241). */
  notShown: (list: NotShownList) => void
  /** Pauses the game, or keeps one that has not started paused. */
  halt: () => void
  /** Each choice as the page hands it out, for the add-on. */
  chose?: (choice: LiveChoice) => void
  /** The words of a line that the game's text box prints, in Showdown's battle room (#247). */
  words?: Words
}

/** The status line while a round plays: the late line while the round prints it (D7). */
const playingLine = (print: string | undefined) => (print === LATE_LINE ? LATE_LINE : LIVE_PLAYING)

/** The line `print` as the text box says it where the page stands. */
const boxed = (print: string | undefined, words: Words | undefined) =>
  print === undefined || words === undefined ? print : words(print)

class LivePlayer {
  readonly battle = new LiveFollow()
  readonly choices: LiveChoice[] = []
  stopped: string | undefined
  ended = false
  begun = false
  running: Running | undefined
  private print: string | undefined
  private answeredRqid: number | undefined
  private adapter = 0
  private actions: number | undefined
  private readonly loading: LiveLoad
  private readonly above: AboveGame
  private readonly list: LiveList
  private readonly deps: LiveDeps

  constructor(deps: LiveDeps) {
    this.deps = deps
    this.loading = new LiveLoad(deps)
    this.above = new AboveGame(deps.above)
    this.list = new LiveList(deps.notShown)
    deps.hook.onRunEnd((report) => {
      this.onRunEnd(report)
    })
    // A round reaches its menu with no message: the battle may have moved on while its blocks
    // played, so the menu closes as soon as it opens.
    deps.hook.onUntil((report) => {
      this.list.at(report.step)
      this.step()
    })
  }

  get files(): Files | undefined {
    return this.loading.files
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
    this.battle.receive(room, text)
    const { error } = this.battle.battle
    if (error !== undefined && text.split('\n').includes(`|error|${error}`)) {
      this.print = showdownLine(error)
      this.answeredRqid = undefined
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

  /** Builds again where the last message changed the log or settled it, then takes the next step. */
  private follow(): void {
    this.rebuild()
    this.step()
  }

  /** Builds the battle again once the build files are there. */
  private rebuild(): void {
    const { files } = this
    if (files === undefined) return
    this.guarded(() => {
      this.battle.follow(files.numbers)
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
    this.deps.halt()
    this.above.stopped(sentence)
    this.deps.say(sentence)
    return false
  }

  private queue(running: Running): void {
    this.running = running
    this.above.clear()
    this.list.queued(running, this.battle)
    this.deps.hook.queueRun(running.plan)
  }

  /** The next step of the play; a throw in it stops the page like any other (#185). */
  private step(): void {
    this.guarded(() => {
      this.advance()
    })
  }

  private advance(): void {
    const { files, running } = this
    if (this.stopped !== undefined || files === undefined) return
    if (!this.begun) this.begin()
    else if (running === undefined) this.round(files)
    else if (this.atPick(this.renew(running)) && this.outrun(running)) this.close(files, running)
  }

  /** `running`, its menu's request replaced by a new one for the same decision: Showdown sends
   * one after it refused a choice, and the log stays as it was. */
  private renew(running: Running): Running {
    const { request, log } = this.battle.battle
    const asked = running.request
    if (asked === undefined || request === undefined || log !== running.log) return running
    if (menuOf(request) === menuOf(asked)) running.request = request
    return running
  }

  private begin(): void {
    const entry = this.loading.entry(this.battle)
    if (entry === undefined) return
    this.queue(entry)
    this.begun = true
    this.loading.start()
  }

  /** Whether the run waits for the player's pick at its menu. */
  atPick({ plan }: Running): boolean {
    const at = pickStep(plan)
    const report = this.deps.hook.runReport()
    return at !== undefined && report.status === 'running' && report.step >= at
  }

  /** Whether the open menu's battle moved on: the Showdown tab answered first. */
  private outrun({ request, log }: Running): boolean {
    const now = this.battle.battle
    return now.log !== log || now.request?.rqid !== request?.rqid
  }

  private close({ numbers }: Files, { request }: Running): void {
    const { adapter, actions } = this
    const plan =
      actions === undefined
        ? firstCloseRun(numbers, adapter, this.battle.style(), firstPresses(request))
        : closeRun(numbers, adapter, actions)
    this.queue({ kind: 'close', plan, log: this.battle.battle.log })
  }

  /** The new blocks, then the menu the open request asks for, unless it was answered. */
  private round({ numbers }: Files): void {
    const { request, log } = this.battle.battle
    const menu = request?.rqid === this.answeredRqid ? undefined : request && menuOf(request)
    const blocks = this.battle.take()
    if (blocks.length === 0 && menu === undefined && this.print === undefined) {
      this.checkEnd()
      return
    }
    const pp =
      menu === 'turn' && request ? ppCommands(request, this.battle.frontMonIds(numbers)) : []
    const fill = this.fill(numbers, request)
    const print = boxed(this.print, this.deps.words)
    const plan = roundRun(numbers, this.adapter, { print, blocks, pp, menu, fill })
    this.queue({ kind: 'round', plan, blocks, request: menu && request, log })
    this.deps.say(playingLine(this.print))
    this.print = undefined
  }

  /** The battle positions that a party list for `request` fills. */
  private fill(numbers: Bw2Numbers, request: Protocol.Request | undefined): number[] {
    return request ? fillPositions(this.battle.side(numbers).setup, forcedPlaces(request)) : []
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
    // The client's actions come from the answers to the page's menus alone: a block's answer
    // points at another of the client's words.
    if (running.kind === 'close' || running.request !== undefined) {
      this.actions = answerAt(numbers, this.adapter, this.deps.read) ?? this.actions
    }
    if (running.kind === 'round' && running.request !== undefined) {
      this.answer(numbers, running.request)
    }
  }

  /** The hold once the entry ended, at the first menu of the request and log the entry began
   * with; when the battle moved on meanwhile, the hold closes that menu by keys at once. */
  private held(entry: Running, numbers: Bw2Numbers): void {
    this.adapter = playerAdapter(numbers, (address) => this.deps.read(address, 4))
    // The line of the start would stay over the first menu (#185).
    this.deps.say(LIVE_PLAYING)
    if (this.outrun(entry)) {
      const plan = holdRun(numbers, this.adapter, this.battle.style(), firstPresses(entry.request))
      this.queue({ kind: 'close', plan, log: this.battle.battle.log })
      return
    }
    const { request, log } = entry
    this.queue({ kind: 'round', plan: holdRun(numbers, this.adapter), request, log })
  }

  /** Reads the player's picks and hands out their answer, or prints why they have none and opens the
   * same menu again. */
  private answer(numbers: Bw2Numbers, request: Protocol.Request): void {
    const picks = readPicks(numbers, this.adapter, this.deps.read)
    const answer = liveAnswer(request, picks, this.battle.side(numbers))
    if ('choice' in answer) {
      const choice = { press: this.choices.length + 1, choice: answer.choice }
      this.choices.push(choice)
      this.answeredRqid = request.rqid
      this.above.picked(choice.press)
      this.deps.chose?.(choice)
      return
    }
    const place = this.battle.style() === 'double' ? answer.place : undefined
    const round = { blocks: [], menu: menuOf(request), fill: this.fill(numbers, request) }
    const print = refusalLine(answer.reason, place, round.menu === 'turn')
    const plan = roundRun(numbers, this.adapter, { ...round, print })
    this.queue({ kind: 'round', plan, request, log: this.battle.battle.log })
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

/** The page's live play; `load` runs when live play opens, `picked` once the dump is picked. */
export function livePlayer(deps: LiveDeps): LiveHook & {
  load: () => Promise<boolean>
  picked: (launch: () => void) => void
  refused: (sentence: string) => void
  rejoin: (room: string, battle: LiveBattle) => void
} {
  const player = new LivePlayer(deps)
  return {
    load: () => player.load(),
    picked: (launch: () => void) => {
      player.picked(launch)
    },
    refused: (sentence: string) => {
      player.refused(sentence)
    },
    receive: (room: string, text: string) => {
      player.receive(room, text)
    },
    rejoin: (room: string, battle: LiveBattle) => {
      player.rejoin(room, battle)
    },
    answered: (press: number, refusal?: string) => {
      player.answered(press, refusal)
    },
    progress: () => progressOf(player),
    choices: () => [...player.choices],
  }
}
