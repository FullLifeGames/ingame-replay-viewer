// The frame hook's states (#72, #223): the load of a run that starts from one and the keeping of the
// states at a run's marks. EmulatorJS's own loadState writes one file name and removes it five
// seconds later, which would take the file of a second load within those seconds; so each load here
// writes a name of its own and removes that one. The core reads the file while it runs on, and the
// check says whether main RAM came back as the state's mark left it.
import type { RunPlan } from '../../gen5/hook.ts'
import { MAIN_RAM_SIZE, MAIN_RAM_START, type MainRam } from '../../gen5/main-ram.ts'
import { keptName } from '../../gen5/replay-plan.ts'
import { fromBase64, sha256 } from './codec.ts'
import { type KeptState, KeptStates } from './kept-state.ts'

/** The parts of EmulatorJS's game manager that a load calls. */
export interface StateGame {
  FS: { writeFile(path: string, data: Uint8Array): void; unlink(path: string): void }
  functions: { loadState(name: string, reverse: number): unknown }
  clearEJSResetTimer?(): void
}

/** As long as EmulatorJS leaves its own file. */
const FILE_MS = 5000

const UNCHECKED = 'main RAM after the load went unchecked: the page has no SHA-256 without HTTPS'

/** What the check of a load against a hash says, once the hash of `ram` is taken. */
async function hashCheck(ram: Uint8Array, stateSha: string | undefined): Promise<string> {
  const hash = await sha256(ram)
  if (hash === undefined) return UNCHECKED
  const checked = `main RAM after the load ${hash === stateSha ? 'equals' : 'DIFFERS FROM'}`
  return `${checked} the mark's hash (${hash.slice(0, 12)})`
}

const COPY_EQUAL = 'main RAM after the load equals the copy kept with the state'
const COPY_DIFFERS = 'main RAM after the load differs from the copy kept with the state'

const same = (ram: Uint8Array, copy: Uint8Array) =>
  ram.length === copy.length && ram.every((byte, i) => byte === copy[i])

/** A load that took hold: the run starts at the state's emulated frame. `failed` stops it. A kept
 * state's check is at hand (`check`); a plan's own state is held against a hash (`hashed`). */
export interface Loaded {
  frame: number
  failed?: string
  check?: string
  hashed?: Promise<string>
}

interface Under {
  page: number
  frame: number
  kept: KeptState | undefined
}

export class StateLoads {
  private readonly kept = new KeptStates()
  private under: Under | undefined
  private loads = 0

  /** A run queued now takes the place of a load under way. */
  reset(): void {
    this.under = undefined
  }

  /** One frame of a plan that starts from a state: the load is asked for, then, at the first frame
   * after it, what came of it. Undefined while the load runs. */
  step(g: StateGame, ram: () => MainRam, plan: RunPlan, page: number): Loaded | undefined {
    const under = this.under
    if (!under) return this.ask(g, ram, plan, page)
    if (page <= under.page) return undefined
    this.under = undefined
    return this.checked(ram().read(MAIN_RAM_START, MAIN_RAM_SIZE), under, plan.stateSha)
  }

  /** Loads the plan's state, the one kept at `from` or its own bytes. */
  private ask(g: StateGame, ram: () => MainRam, plan: RunPlan, page: number): Loaded | undefined {
    const kept = plan.from === undefined ? undefined : this.kept.of(plan.from)
    if (plan.from !== undefined && !kept) {
      return { frame: 0, failed: `no state is kept at the mark ${plan.from}` }
    }
    // A state in the heap holds a second copy of main RAM, so the scan runs before the load.
    ram()
    this.write(g, kept?.state ?? fromBase64(plan.state ?? ''))
    this.under = { page, frame: kept?.frame ?? plan.startFrame, kept }
    return undefined
  }

  private checked(now: Uint8Array, under: Under, stateSha: string | undefined): Loaded {
    const { frame, kept } = under
    if (!kept) return { frame, hashed: hashCheck(now, stateSha) }
    if (same(now, kept.ram)) return { frame, check: COPY_EQUAL }
    return { frame, check: COPY_DIFFERS, failed: COPY_DIFFERS }
  }

  /** Writes `state` to a file of its own, has the core load it and removes it later. */
  private write(g: StateGame, state: Uint8Array): void {
    this.loads += 1
    const name = `viewer-${String(this.loads)}.state`
    g.FS.writeFile(`/${name}`, state)
    g.clearEJSResetTimer?.()
    g.functions.loadState(name, 0)
    setTimeout(() => {
      g.FS.unlink(`/${name}`)
    }, FILE_MS)
  }

  /** Keeps the state, main RAM and the frame at each of the plan's marks to keep, under the name
   * of the plan's side, before the frame's writes: a run from there starts with none of them. */
  keep(
    g: StateGame & { getState(): Uint8Array },
    ram: () => MainRam,
    { plan, marks }: { plan: RunPlan; marks: readonly string[] },
    frame: number,
  ): void {
    for (const mark of marks.filter((name) => plan.keepMarks?.includes(name))) {
      // getState serializes main RAM into the heap, so RAM is read first.
      const copy = ram().read(MAIN_RAM_START, MAIN_RAM_SIZE)
      this.kept.keep(keptName(mark, plan.keepAs), { state: g.getState(), ram: copy, frame })
    }
  }
}
