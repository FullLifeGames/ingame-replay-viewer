// Live play on the Gen 5 page (#177): the add-on hands in each message of the battle's server, and
// the page plays the battle in Black 2 as it arrives. Once the battle reaches turn 1 and the dump
// is picked, the page fixes the start and queues the direct entry before the emulator starts; at
// the battle's first menu it holds the server, and from then on each round plays the new blocks,
// then the menu the request asks for. The player's pick there goes out through `choices` with the
// request's ID; a pick with no answer prints why and opens the same menu again. When the Showdown
// tab answers first, the page closes the open menu once the turn plays and hands out nothing; a
// pick in the game before then replaces the tab's choice. The page builds only when the log
// changed (W8-38), and a block it played that a later build changes stops the play by name. The
// hook, main RAM, the status line and the build files come in as parameters.
import type { Protocol } from '@pkmn/protocol'

import type { Bw2Numbers } from '../../gen5/bw2-numbers.ts'
import type {
  Gen5Hook,
  LiveChoice,
  LiveHook,
  LiveProgress,
  RunPlan,
  RunReport,
} from '../../gen5/hook.ts'
import { closeRun, firstCloseRun, holdRun, pickStep, roundRun } from '../../gen5/live-plan.ts'
import { liveAnswer, menuOf, ppCommands } from '../../gen5/live-round.ts'
import { answerAt, readPicks } from '../../gen5/menu.ts'
import type { ReadRam } from '../../gen5/ram-check.ts'
import { entryRun, playerAdapter } from '../../gen5/replay-run.ts'
import type { RoutineBuild } from '../../gen5/routine-order.ts'
import type { LiveBattle } from '../../live/battle.ts'
import type { DiscChoice } from './disc-option.ts'
import { LiveFollow } from './live-follow.ts'
import {
  errorLine,
  LATE_LINE,
  LIVE_ENDED,
  LIVE_LOADING,
  LIVE_PLAYING,
  LIVE_STARTING,
  LIVE_WAITING,
  loadFailedLine,
  refusalLine,
  showdownLine,
  stopLine,
} from './live-words.ts'

interface Files {
  numbers: Bw2Numbers
  routine: RoutineBuild
}

export interface LiveDeps {
  hook: Pick<Gen5Hook, 'queueRun' | 'runReport'> & {
    onRunEnd: (listener: (report: RunReport) => void) => void
    /** Hears each `until` step of the run in hand as it begins: the pick's wait among them. */
    onUntil: (listener: (report: RunReport) => void) => void
  }
  read: ReadRam
  say: (text: string) => void
  buildFiles: () => Promise<Files | { problem: string }>
  /** Each choice as the page hands it out, for the add-on. */
  chose?: (choice: LiveChoice) => void
  /** The page's option for the disc of a film set, read at each start (#182). */
  disc: () => DiscChoice
}

/** The run in hand: the entry, a round, or a close; a menu's request and the log it stood on,
 * for the entry the battle's as the entry began. */
interface Running {
  kind: 'entry' | 'round' | 'close'
  plan: RunPlan
  request?: Protocol.Request | undefined
  log: string
}

/** The status line while a round plays: the late line while the round prints it (D7). */
const playingLine = (print: string | undefined) => (print === LATE_LINE ? LATE_LINE : LIVE_PLAYING)

class LivePlayer {
  readonly battle = new LiveFollow()
  readonly choices: LiveChoice[] = []
  files: Files | undefined
  stopped: string | undefined
  ended = false
  begun = false
  running: Running | undefined
  private print: string | undefined
  private answeredRqid: number | undefined
  private launch: (() => void) | undefined
  private adapter = 0
  private actions: number | undefined
  private readonly deps: LiveDeps

  constructor(deps: LiveDeps) {
    this.deps = deps
    deps.hook.onRunEnd((report) => {
      this.onRunEnd(report)
    })
    // A round reaches its menu with no message: the battle may have moved on while its blocks
    // played, so the menu closes as soon as it opens.
    deps.hook.onUntil(() => {
      this.step()
    })
  }

  async load(): Promise<boolean> {
    this.deps.say(LIVE_LOADING)
    const files = await this.deps.buildFiles()
    if ('problem' in files) return this.stop(loadFailedLine(files.problem))
    this.files = files
    this.deps.say(LIVE_WAITING)
    this.guarded(() => {
      this.battle.follow(this.battle.battle, files.numbers)
    })
    return this.stopped === undefined
  }

  picked(launch: () => void): void {
    this.launch = launch
    this.step()
  }

  receive(room: string, text: string): void {
    if (this.stopped !== undefined) return
    const before = this.battle.receive(room, text)
    const { error } = this.battle.battle
    if (error !== undefined && text.split('\n').includes(`|error|${error}`)) {
      this.print = showdownLine(error)
      this.answeredRqid = undefined
    }
    this.follow(before)
  }

  /** The battle a reloaded Showdown tab sent again: a log that adds nothing leaves the open menu
   * open, and one that changes a played block stops the play by name. */
  rejoin(room: string, battle: LiveBattle): void {
    if (this.stopped !== undefined) return
    this.follow(this.battle.rejoin(room, battle))
  }

  /** Builds again from the battle `before` the last message, then takes the next step. */
  private follow(before: LiveBattle): void {
    const { files } = this
    if (files !== undefined) {
      this.guarded(() => {
        this.battle.follow(before, files.numbers)
      })
    }
    this.step()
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
    this.deps.say(sentence)
    return false
  }

  private queue(running: Running): void {
    this.running = running
    this.deps.hook.queueRun(running.plan)
  }

  private step(): void {
    const { files, running } = this
    if (this.stopped !== undefined || files === undefined) return
    if (!this.begun) this.begin(files)
    else if (running === undefined) this.round(files)
    else if (this.atPick(this.renew(running)) && this.outrun(running)) this.close(files)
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

  private begin({ numbers, routine }: Files): void {
    const { launch } = this
    const { replay } = this.battle
    if (replay === undefined || launch === undefined) return
    const disc = this.deps.disc()
    const { plan } = entryRun(replay, numbers, routine, { hpNumbers: 'shown', disc })
    const { request, log } = this.battle.battle
    this.queue({ kind: 'entry', plan, request, log })
    this.begun = true
    this.deps.say(LIVE_STARTING)
    launch()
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

  private close({ numbers }: Files): void {
    const { adapter, actions } = this
    const plan =
      actions === undefined ? firstCloseRun(numbers, adapter) : closeRun(numbers, adapter, actions)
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
      menu === 'turn' && request ? ppCommands(request, this.battle.frontMonId(numbers)) : []
    const plan = roundRun(numbers, this.adapter, { print: this.print, blocks, pp, menu })
    this.queue({ kind: 'round', plan, request: menu && request, log })
    this.deps.say(playingLine(this.print))
    this.print = undefined
  }

  private checkEnd(): void {
    if (this.ended || !this.battle.ended()) return
    this.ended = true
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
    if (this.outrun(entry)) {
      const plan = holdRun(numbers, this.adapter, true)
      this.queue({ kind: 'close', plan, log: this.battle.battle.log })
      return
    }
    const { request, log } = entry
    this.queue({ kind: 'round', plan: holdRun(numbers, this.adapter), request, log })
  }

  /** Reads the player's pick and hands out its answer, or prints why it has none and opens the
   * same menu again. */
  private answer(numbers: Bw2Numbers, request: Protocol.Request): void {
    // A single asks for one Pokémon, and an answer that holds no action sent nobody.
    const [pick = { kind: 'none' }] = readPicks(numbers, this.adapter, this.deps.read)
    const answer = liveAnswer(request, pick, this.battle.near().species)
    if ('choice' in answer) {
      const choice = { press: this.choices.length + 1, choice: answer.choice }
      this.choices.push(choice)
      this.answeredRqid = request.rqid
      this.deps.chose?.(choice)
      return
    }
    const print = refusalLine(answer.reason)
    const plan = roundRun(numbers, this.adapter, { print, blocks: [], menu: menuOf(request) })
    this.queue({ kind: 'round', plan, request, log: this.battle.battle.log })
  }

  answered(press: number, refusal?: string): void {
    if (press !== this.choices.length || refusal === undefined) return
    if (refusal === 'late') {
      this.print = LATE_LINE
      this.deps.say(LATE_LINE)
    } else this.answeredRqid = undefined
    this.step()
  }
}

/** Where `player` stands once the entry ended: at a menu, or playing blocks. */
function playing(player: LivePlayer, builds: number): LiveProgress {
  const { running } = player
  const request = running?.request
  if (running === undefined || request === undefined || !player.atPick(running)) {
    return { phase: 'playing', builds }
  }
  const menu = menuOf(request)
  return { phase: 'menu', builds, rqid: request.rqid, ...(menu && { menu }) }
}

/** Where `player` stands. */
function progressOf(player: LivePlayer): LiveProgress {
  const { stopped, running } = player
  const { builds } = player.battle
  if (stopped !== undefined) return { phase: 'stopped', stopped, builds }
  if (player.ended) return { phase: 'ended', builds }
  if (player.files === undefined) return { phase: 'loading', builds }
  if (!player.begun) return { phase: 'waiting', builds }
  if (running?.kind === 'entry') return { phase: 'entry', builds }
  return playing(player, builds)
}

/** The page's live play; `load` runs when live play opens, `picked` once the dump is picked. */
export function livePlayer(deps: LiveDeps): LiveHook & {
  load: () => Promise<boolean>
  picked: (launch: () => void) => void
  rejoin: (room: string, battle: LiveBattle) => void
} {
  const player = new LivePlayer(deps)
  return {
    load: () => player.load(),
    picked: (launch: () => void) => {
      player.picked(launch)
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
