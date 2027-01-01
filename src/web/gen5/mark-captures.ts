// What the frame hook (#72) takes at a run's mark: the state if the plan asks for it, the frame's
// picture, the plan's mark values and a hash of main RAM, held until the run's script or the page
// takes them. One picture per emulated frame: EmulatorJS's screenshot has the core write one file
// and polls for it while the core runs on, so a picture shows the core's frame soon after the
// mark's, not the mark's own, and it is the same picture for every mark of that frame. A second
// request on the frame would picture a later one, set by wall time. Each request waits until the
// one before has come or was refused, so pictures keep the frames' order and a refused one holds up
// no later one. Keyed by the page's frame counter, which the hook's `preMainLoop` sees once per core
// frame.
import type { MarkRecord, RunPlan } from '../../gen5/hook.ts'
import { MAIN_RAM_SIZE, MAIN_RAM_START, type MainRam } from '../../gen5/main-ram.ts'
import { changedValues, readRef, type ReadRam } from '../../gen5/ram-check.ts'
import { sha256, toBase64 } from './codec.ts'

interface Capture {
  state: Uint8Array
  shot: Promise<Uint8Array>
}

interface Game {
  getState(): Uint8Array
  screenshot(): Promise<Uint8Array>
}

/** Where a mark stands: the run's plan and start, the two frame counters and main RAM. */
export interface MarkPlace {
  plan: RunPlan | undefined
  begin: number
  frame: number
  page: number
  ram: MainRam
  read: ReadRam
}

/** The plan's mark values read now, as `name=0x…`. */
function markValues(plan: RunPlan | undefined, read: ReadRam): string {
  const refs = plan?.markRefs ?? []
  const none = refs.map(() => undefined)
  const values = refs.map((ref) => readRef(ref, read))
  return changedValues(refs, none, values)
}

/** Hears the name of each mark a run reaches, after the frame it stands at (#223). */
export type MarkListener = (name: string) => void

export class MarkCaptures {
  readonly listeners: MarkListener[] = []
  /** The marks taken that the listeners have not heard. */
  private reached: string[] = []
  private readonly captures = new Map<string, Capture>()
  private last: { page: number; shot: Promise<Uint8Array> } | undefined

  /** The state now, the frame's picture and a hash of main RAM now, as the mark's record. */
  capture(game: Game, name: string, at: MarkPlace): MarkRecord {
    // getState serializes main RAM into the heap: a second copy the scan would also find.
    const ramNow = at.ram.read(MAIN_RAM_START, MAIN_RAM_SIZE)
    const stateMarks = at.plan?.stateMarks
    const taken = stateMarks === undefined || stateMarks.includes(name)
    const state = taken ? game.getState() : new Uint8Array()
    this.captures.set(name, { state, shot: this.shotOf(game, at.page) })
    this.reached.push(name)
    const record: MarkRecord = {
      name,
      frame: at.frame,
      pageFrame: at.page,
      wallMs: Math.round(performance.now() - at.begin),
      stateBytes: state.length,
      values: markValues(at.plan, at.read),
    }
    void sha256(ramNow).then((hash) => {
      if (hash !== undefined) record.ramSha = hash
    })
    return record
  }

  /** Tells the listeners each mark taken since the last call. */
  tell(): void {
    for (const name of this.reached.splice(0)) {
      for (const listener of this.listeners) listener(name)
    }
  }

  /** A mark's state and picture in base64, handed over once. */
  async take(name: string): Promise<{ state: string; shot: string } | undefined> {
    const taken = this.captures.get(name)
    if (!taken) return undefined
    this.captures.delete(name)
    return { state: toBase64(taken.state), shot: toBase64(await taken.shot) }
  }

  /** The core's picture now, in the marks' queue: EmulatorJS writes one file for all. */
  picture(game: Game, page: number): Promise<Uint8Array> {
    return this.shotOf(game, page)
  }

  private shotOf(game: Game, page: number): Promise<Uint8Array> {
    if (this.last?.page === page) return this.last.shot
    const ask = () => game.screenshot()
    const shot = (this.last?.shot ?? Promise.resolve()).then(ask, ask)
    this.last = { page, shot }
    return shot
  }
}
