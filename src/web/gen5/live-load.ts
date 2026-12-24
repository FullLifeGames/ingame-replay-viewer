// What the Gen 5 live page holds and says before the battle's first block (#241): the two build
// files, the status line until the start, and the refusal of a wrong file picked as the dump. The
// refusal stays when the files arrive, and a right file takes it off.
import type { Bw2Numbers } from '../../gen5/bw2-numbers.ts'
import type { RoutineBuild } from '../../gen5/routine-order.ts'
import { LIVE_LOADING, LIVE_WAITING, loadFailedLine } from './live-words.ts'

export interface Files {
  numbers: Bw2Numbers
  routine: RoutineBuild
}

export interface LoadDeps {
  say: (text: string) => void
  buildFiles: () => Promise<Files | { problem: string }>
}

export class LiveLoad {
  files: Files | undefined
  private refusal: string | undefined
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

  /** The dump is picked: the refusal goes. */
  picked(): void {
    this.refusal = undefined
    this.deps.say(this.line())
  }

  private line(): string {
    return this.refusal ?? (this.files === undefined ? LIVE_LOADING : LIVE_WAITING)
  }
}
