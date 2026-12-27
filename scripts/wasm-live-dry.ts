// The module's live battle without the module (scripts/wasm-live.ts, #194): a game that holds the
// stream the page writes, opens the menu of its last CHOOSE at once, and ends it with the pick once
// the run pressed the menu's keys. Its parties are what the stream tells Emerald of them, in a random
// battle with the copies of the first Pokémon that fill up each team (#258). The dry
// run gives the count of menus that bounds the module's run, and the choices it must repeat.
import { type BattlerPosition, POSITION, sideOf } from '../src/gen3/stream/format.ts'
import type { Instruction, Stream } from '../src/gen3/stream/instructions.ts'
import { moveOf } from '../src/gen3/tables/lookup.ts'
import type { LiveMirror } from '../src/web/wasm/live-channel.ts'
import type { Progress } from '../src/web/wasm/progress.ts'
import type { MonRead } from './wasm-live-parties.ts'
import { STATUS_BITS } from './wasm-live-parties.ts'
import type { Setup } from './wasm-live-battle.ts'
import { type GameReads, type LiveResult, LiveRun, type Outcome } from './wasm-live-run.ts'
import { setupOf } from './wasm-live-revival.ts'
import { GrowingStream } from './wasm-live-stream.ts'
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
  private readonly bytes = new GrowingStream()
  private stream: Stream
  private readonly held: Instruction[] = []
  private readonly parties: Readonly<Record<PartySide, MonRead[]>>
  /** The species a MON brought, by party slot: the game reads it at a switch-in. */
  private readonly arrived = new Map<string, number>()
  /** The form a party slot keeps: a Mega Evolution, or a lasting change (#252). */
  private readonly kept = new Map<string, number>()
  /** The party slot at each position. */
  private readonly field: Record<BattlerPosition, number> = {
    near: 0,
    far: 0,
    nearRight: 0,
    farRight: 0,
  }
  private menus = 0
  private live: LiveMirror = {
    menu: 0,
    state: 'idle',
    end: 'none',
    slot: 0,
    gimmick: false,
    target: 0,
  }

  constructor(stream: Uint8Array, filler = false) {
    this.stream = this.bytes.add(stream)
    const { parties } = this.stream
    const party = (side: PartySide) =>
      parties[side].map((mon) => ({
        species: mon?.species ?? 0,
        hp: mon?.maxHp ?? 0,
        maxHp: mon?.maxHp ?? 0,
        status: 0,
        level: mon?.level ?? 0,
      }))
    this.parties = { near: party('near'), far: party('far') }
    if (filler) for (const side of ['near', 'far'] as const) this.fill(side)
    this.play()
  }

  /** Each empty slot up to the side's team size holds a copy of its first Pokémon, as the ROM
   * fills it (FillUnrevealedTeamMembers in rom/gen3/src/replay_setup.c). */
  private fill(side: PartySide): void {
    const party = this.parties[side]
    const first = party.find(({ species }) => species !== 0)
    if (first === undefined) return
    let mons = party.filter(({ species }) => species !== 0).length
    for (const [slot, mon] of party.entries()) {
      if (mon.species !== 0 || mons >= this.stream.trainers[side].teamSize) continue
      party[slot] = { ...first }
      mons += 1
    }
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

  onField(position: number): number | undefined {
    const names = Object.keys(POSITION) as BattlerPosition[]
    const name = names.find((at) => POSITION[at] === position)
    if (name === undefined) throw new Error(`no position ${String(position)}`)
    if (this.stream.battleType === 'single' && !(name === 'near' || name === 'far'))
      return undefined
    const slot = this.field[name]
    return this.mon(sideOf(name), slot).hp === 0 ? undefined : slot
  }

  outcome(): Outcome {
    const end = this.held.find((instruction): instruction is End => instruction.op === 'end')
    if (end === undefined) return 'none'
    return end.outcome === 'unknown' ? 'tie' : end.outcome
  }

  append(part: Uint8Array): void {
    this.stream = this.bytes.add(part)
    this.play()
  }

  /** The open menu ends with `pick`. */
  answer({ end, slot, gimmick, target = 0 }: Pick): void {
    this.live = { menu: this.menus, state: 'ended', end, slot, gimmick, target }
  }

  /** Plays the instructions that came. */
  private play(): void {
    for (const instruction of this.stream.instructions.slice(this.held.length)) {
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
    if (instruction.op === 'mon') this.arrive(instruction)
    this.noteParty(instruction)
    if (instruction.op === 'illusionOff') this.takeOff(instruction)
    this.noteForm(instruction)
  }

  /** MON: the slot holds another record from then on; a spec's game may miss it. */
  protected arrive({ side, slot, mon }: Extract<Instruction, { op: 'mon' }>): void {
    const { species, maxHp, level } = mon
    this.arrived.set(`${side} ${String(slot)}`, species)
    this.change(side, slot, { species, maxHp, hp: maxHp, level, status: 0 })
  }

  private noteParty(instruction: Instruction): void {
    const { op } = instruction
    if (op === 'sendOut' || op === 'switchIn') {
      const { side, slot, hp, status } = instruction
      this.field[side] = slot
      this.comeIn(sideOf(side), slot)
      this.change(sideOf(side), slot, { hp, status: wordOf(status) })
    } else if (op === 'hp' || op === 'faint') {
      const { side } = instruction
      this.change(sideOf(side), this.field[side], { hp: op === 'hp' ? instruction.hp : 0 })
    } else if (op === 'maxHp') {
      const { slot, hp, maxHp } = instruction
      this.change(sideOf(instruction.side), slot, { hp, maxHp })
    } else if (op === 'status') {
      const { slot, status } = instruction
      this.change(sideOf(instruction.side), slot, { status: wordOf(status) })
    } else if (op === 'move' && instruction.move === moveOf('Ally Switch').number) {
      this.changePlaces(instruction.user)
    }
  }

  /** ILLUSION_OFF: the real Pokémon takes the disguise's position with its HP and status. */
  private takeOff({ side, slot }: Extract<Instruction, { op: 'illusionOff' }>): void {
    const { hp, status } = this.mon(sideOf(side), this.field[side])
    this.field[side] = slot
    this.comeIn(sideOf(side), slot)
    this.change(sideOf(side), slot, { hp, status })
  }

  /** A mon enters in the form its slot keeps, else in the table's, as Replay_PutMonOnField does. */
  private comeIn(side: PartySide, slot: number): void {
    const key = `${side} ${String(slot)}`
    const listed = this.arrived.get(key) ?? this.stream.parties[side][slot]?.species
    const species = this.kept.get(key) ?? listed
    if (species !== undefined) this.change(side, slot, { species })
  }

  /** FORM_CHANGE and MEGA_EVOLVE change the species of the mon at the position. */
  private noteForm(instruction: Instruction): void {
    const { op } = instruction
    if (op !== 'formChange' && op !== 'megaEvolve') return
    const side = sideOf(instruction.side)
    const slot = this.field[instruction.side]
    const { species } = instruction
    this.change(side, slot, { species })
    if (op === 'megaEvolve' || instruction.lasting)
      this.kept.set(`${side} ${String(slot)}`, species)
  }

  /** Ally Switch: the game's move animation changes the two Pokémon of the user's side. */
  private changePlaces(user: BattlerPosition): void {
    const [left, right] =
      sideOf(user) === 'near' ? (['near', 'nearRight'] as const) : (['far', 'farRight'] as const)
    const slot = this.field[left]
    this.field[left] = this.field[right]
    this.field[right] = slot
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
  gameOf?: (stream: Uint8Array) => DryGame,
  setup?: Setup,
): DryRun {
  const run = new LiveRun(seed, MOST_MENUS, setup)
  const game = gameOf?.(run.stream) ?? new DryGame(run.stream, setup?.random !== undefined)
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
