// The module's live battle without the module (scripts/wasm-live.ts, #194): a game that holds the
// stream the page writes, opens the menu of its last CHOOSE at once, and ends it with the pick once
// the run pressed the menu's keys. Its parties are what the stream tells Emerald of them. The dry
// run gives the count of menus that bounds the module's run, and the choices it must repeat.
import { decodeStream } from '../src/gen3/stream/decode.ts'
import { sideOf, STREAM_OFFSET } from '../src/gen3/stream/format.ts'
import type { Instruction, Stream } from '../src/gen3/stream/instructions.ts'
import type { LiveMirror } from '../src/web/wasm/live-channel.ts'
import type { Progress } from '../src/web/wasm/progress.ts'
import type { MonRead } from './wasm-live-parties.ts'
import { STATUS_BITS } from './wasm-live-parties.ts'
import type { Setup } from './wasm-live-battle.ts'
import { type GameReads, type LiveResult, LiveRun, type Outcome } from './wasm-live-run.ts'
import { setupOf } from './wasm-live-revival.ts'
import type { Pick } from './wasm-run-choose-keys.ts'

type PartySide = 'near' | 'far'
type End = Extract<Instruction, { op: 'end' }>

const wordOf = (status: string): number =>
  status === 'none' ? 0 : STATUS_BITS[status as keyof typeof STATUS_BITS]

/** More menus than a battle of the run's seeds holds. */
const MOST_MENUS = 200

export class DryGame implements GameReads {
  /** The text of each PRINT, in order. */
  readonly printed: string[] = []
  private bytes = new Uint8Array()
  private readonly held: Instruction[] = []
  private readonly parties: Readonly<Record<PartySide, MonRead[]>>
  /** The slot on the field. */
  private readonly field = { near: 0, far: 0 }
  private menus = 0
  private live: LiveMirror = {
    menu: 0,
    state: 'idle',
    end: 'none',
    slot: 0,
    tera: false,
    target: 0,
  }

  constructor(stream: Uint8Array) {
    const { parties } = this.decode(stream)
    const party = (side: PartySide) =>
      parties[side].map((mon) => ({
        species: mon?.species ?? 0,
        hp: mon?.maxHp ?? 0,
        maxHp: mon?.maxHp ?? 0,
        status: 0,
        level: mon?.level ?? 0,
      }))
    this.parties = { near: party('near'), far: party('far') }
    this.play()
  }

  mirror(): LiveMirror {
    return this.live
  }

  progress(): Progress {
    const done = this.held.length
    const finished = this.held.at(-1)?.op === 'end'
    return { done, total: done, turn: 0, error: 0, finished, playing: !finished }
  }

  mon(side: PartySide, slot: number): MonRead {
    const mon = this.parties[side][slot]
    if (mon === undefined) throw new Error(`no slot ${String(slot)}`)
    return mon
  }

  outcome(): Outcome {
    const end = this.held.find((instruction): instruction is End => instruction.op === 'end')
    if (end === undefined) return 'none'
    return end.outcome === 'unknown' ? 'tie' : end.outcome
  }

  append(part: Uint8Array): void {
    this.decode(part)
    this.play()
  }

  /** The open menu ends with `pick`. */
  answer({ end, slot, tera }: Pick): void {
    this.live = { menu: this.menus, state: 'ended', end, slot, tera, target: 0 }
  }

  /** Holds `more` after the bytes before it. */
  private decode(more: Uint8Array): Stream {
    this.bytes = new Uint8Array([...this.bytes, ...more])
    const header = new DataView(this.bytes.buffer)
    const offset = header.getUint32(STREAM_OFFSET.instructionsOffset, true)
    header.setUint32(STREAM_OFFSET.instructionsLength, this.bytes.length - offset, true)
    return decodeStream(this.bytes)
  }

  /** Plays the instructions that came. */
  private play(): void {
    for (const instruction of decodeStream(this.bytes).instructions.slice(this.held.length)) {
      this.held.push(instruction)
      this.note(instruction)
    }
  }

  private note(instruction: Instruction): void {
    if (instruction.op === 'print') this.printed.push(instruction.text)
    if (instruction.op === 'choose') {
      this.menus += 1
      this.live = { ...this.live, menu: this.menus, state: 'open' }
    }
    this.noteParty(instruction)
  }

  private noteParty(instruction: Instruction): void {
    const { op } = instruction
    if (op === 'sendOut' || op === 'switchIn') {
      const { slot, hp, status } = instruction
      const side = sideOf(instruction.side)
      this.field[side] = slot
      this.change(side, slot, { hp, status: wordOf(status) })
    } else if (op === 'hp' || op === 'faint') {
      const side = sideOf(instruction.side)
      this.change(side, this.field[side], { hp: op === 'hp' ? instruction.hp : 0 })
    } else if (op === 'maxHp') {
      const { slot, hp, maxHp } = instruction
      this.change(sideOf(instruction.side), slot, { hp, maxHp })
    } else if (op === 'status') {
      const { slot, status } = instruction
      this.change(sideOf(instruction.side), slot, { status: wordOf(status) })
    }
  }

  private change(side: PartySide, slot: number, values: Partial<MonRead>): void {
    const party = this.parties[side]
    party[slot] = { ...this.mon(side, slot), ...values }
  }
}

export interface DryRun {
  readonly result: LiveResult
  /** Each line the stream prints. */
  readonly printed: readonly string[]
}

/** Plays the battle of `seed` in a dry game; a spec makes one that plays it wrong. */
export function dryRun(
  seed: number,
  gameOf: (stream: Uint8Array) => DryGame = (stream) => new DryGame(stream),
  setup?: Setup,
): DryRun {
  const run = new LiveRun(seed, MOST_MENUS, setup)
  const game = gameOf(run.stream)
  for (let frame = 1; ; frame += 1) {
    const view = { frame, mirror: game.mirror(), progress: game.progress() }
    const { append, done } = run.step(view, game)
    if (done) return { result: run.result, printed: game.printed }
    if (append !== undefined) game.append(append)
    else if (run.pressed !== undefined) game.answer(run.pressed)
  }
}

/** The dry run of `seed` in the battle of the run `name`, and the run for the module, in one
 * module of Vite's runner. */
export function planLive(seed: number, name: string): { dry: DryRun; run: LiveRun } {
  const setup = setupOf(name)
  const dry = dryRun(seed, undefined, setup)
  return { dry, run: new LiveRun(seed, dry.result.menus, setup) }
}
