// What the Gen 5 live page holds and says until the game starts (#241): the two build files, the
// status line, the refusal of a wrong file picked as the dump, and the entry's plan once the dump
// is picked and the battle is ready. The refusal stays when the files arrive, and a right file
// takes it off.
import type { Bw2Numbers } from '../../gen5/bw2-numbers.ts'
import { entryRun } from '../../gen5/replay-run.ts'
import { isLate } from '../../live/first-request.ts'
import type { RoutineBuild } from '../../gen5/routine-order.ts'
import type { DiscChoice } from './disc-option.ts'
import type { LiveFollow } from './live-follow.ts'
import type { Running } from './live-progress.ts'
import {
  LATE_NO_DUMP,
  LIVE_LOADING,
  LIVE_STARTING,
  LIVE_WAITING,
  loadFailedLine,
} from './live-words.ts'

export interface Files {
  numbers: Bw2Numbers
  routine: RoutineBuild
}

export interface LoadDeps {
  say: (text: string) => void
  buildFiles: () => Promise<Files | { problem: string }>
  /** The page's option for the disc of a film set, read at each start (#182). */
  disc: () => DiscChoice
}

export class LiveLoad {
  files: Files | undefined
  private refusal: string | undefined
  private launch: (() => void) | undefined
  /** The battle is past turn 1, so the file is all that the game waits for. */
  private late = false
  private readonly deps: LoadDeps

  constructor(deps: LoadDeps) {
    this.deps = deps
  }

  /** Fetches the build files; the sentence why the page cannot play when they did not load. */
  async loadFiles(): Promise<string | undefined> {
    this.deps.say(LIVE_LOADING)
    const files = await this.deps.buildFiles()
    if ('problem' in files) return loadFailedLine(files.problem)
    this.files = files
    this.deps.say(this.line())
    return undefined
  }

  /** Says why the picked file is no dump, and keeps it until a right one is picked. */
  refused(sentence: string): void {
    this.refusal = sentence
    this.deps.say(sentence)
  }

  /** The dump is picked: the refusal goes, and `launch` waits for the battle. */
  picked(launch: () => void): void {
    this.launch = launch
    this.refusal = undefined
    this.deps.say(this.line())
  }

  /** The entry's run, once the dump is picked and `follow` holds a battle that is ready. */
  entry(follow: LiveFollow): Running | undefined {
    const { files, launch } = this
    const { replay, first, battle } = follow
    this.heard(isLate(battle))
    if (files === undefined || replay === undefined || launch === undefined) return undefined
    const { plan } = entryRun(replay, files.numbers, files.routine, { disc: this.deps.disc() })
    // Its first menu asks the battle's first request, however far the battle is by now.
    return { kind: 'entry', plan, log: '', ...first }
  }

  /** Says it as a battle turns out to be past turn 1 while the file is missing. */
  private heard(late: boolean): void {
    if (late === this.late) return
    this.late = late
    if (this.launch === undefined) this.deps.say(this.line())
  }

  /** Says that Black 2 starts, and starts the emulator. */
  start(): void {
    this.deps.say(LIVE_STARTING)
    this.launch?.()
  }

  private line(): string {
    if (this.refusal !== undefined) return this.refusal
    if (this.files === undefined) return LIVE_LOADING
    return this.late && this.launch === undefined ? LATE_NO_DUMP : LIVE_WAITING
  }
}
