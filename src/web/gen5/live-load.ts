// What the Gen 5 live page holds and says until the game starts (#241): the two build files, the
// status line, the refusal of a wrong file picked as the dump, and the entry's plan once the dump
// is picked and the battle is ready. The line names turn 1 only where it holds (#260). The refusal
// stays when the files arrive, and a right file takes it off.
import type { Bw2Numbers } from '../../gen5/bw2-numbers.ts'
import { entryRun } from '../../gen5/replay-run.ts'
import { isLate } from '../../live/first-request.ts'
import { liveReady } from '../../gen5/live-round.ts'
import type { RoutineBuild } from '../../gen5/routine-order.ts'
import type { DiscChoice } from './disc-option.ts'
import type { LiveFollow } from './live-follow.ts'
import type { Running } from './live-progress.ts'
import type { LiveScenery } from './live-scenery.ts'
import { LIVE_LOADING, LIVE_STARTING, LIVE_WAITING, loadFailedLine, NO_DUMP } from './live-words.ts'

export interface Files {
  numbers: Bw2Numbers
  routine: RoutineBuild
}

export interface LoadDeps {
  say: (text: string) => void
  buildFiles: () => Promise<Files | { problem: string }>
  /** The page's option for the disc of a film set, read at each start (#182). */
  disc: () => DiscChoice
  /** The page asks for the game file with a prompt of its own and joins once it has it, as in the
   * battle room. */
  asksFile?: boolean
}

/** How far the battle is, as the page has read it: nothing yet, before turn 1, ready for the file
 * alone (at turn 1 with a move to pick, or past it), or in between. */
type Stage = 'unread' | 'preview' | 'ready' | 'begins'

function stageOf({ battle }: LiveFollow): Stage {
  if (battle.log === '') return 'unread'
  if (isLate(battle) || liveReady(battle)) return 'ready'
  return battle.log.includes('|turn|1\n') ? 'begins' : 'preview'
}

export class LiveLoad {
  files: Files | undefined
  private refusal: string | undefined
  private launch: (() => void) | undefined
  private stage: Stage = 'unread'
  private readonly deps: LoadDeps
  private readonly scenery: LiveScenery

  constructor(deps: LoadDeps, scenery: LiveScenery) {
    this.deps = deps
    this.scenery = scenery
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
    const { replay, first } = follow
    this.heard(stageOf(follow))
    if (files === undefined || replay === undefined || launch === undefined) return undefined
    const chosen = this.scenery.entry(replay)
    const { plan } = entryRun(chosen, files.numbers, files.routine, { disc: this.deps.disc() })
    follow.joins.entered()
    // Its first menu asks the battle's first request, however far the battle is by now.
    return { kind: 'entry', plan, log: '', ...first }
  }

  /** Whether the battle that the page read stands before turn 1. */
  get preview(): boolean {
    return this.stage === 'preview'
  }

  /** Says the line anew as the battle gets further. */
  private heard(stage: Stage): void {
    if (stage === this.stage) return
    const said = this.line()
    this.stage = stage
    if (this.line() !== said) this.deps.say(this.line())
  }

  /** Says that Black 2 starts, and starts the emulator. */
  start(): void {
    this.deps.say(LIVE_STARTING)
    this.launch?.()
  }

  private line(): string {
    if (this.refusal !== undefined) return this.refusal
    if (this.files === undefined) return LIVE_LOADING
    const { launch, stage } = this
    // The prompt asks for the file itself, and before the join the page knows no turn.
    if (this.deps.asksFile && (launch === undefined || stage === 'unread')) return ''
    return launch === undefined && stage === 'ready' ? NO_DUMP : LIVE_WAITING
  }
}
