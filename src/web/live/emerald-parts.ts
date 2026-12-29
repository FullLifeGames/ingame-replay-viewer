// The parts of a live battle on their way into the game (#193): the ones it does not hold yet wait
// until its module is ready, and the first of them starts it. In a battle past turn 1 the game goes
// to the newest turn out of sight first (#260).
import type { LatePart } from '../../gen3/live-late'
import type { LiveMirror } from '../wasm/live-channel'
import type { Menu } from './emerald-menus'
import type { EmeraldProgress } from './emerald-page'

/** The game as the player needs it; its module is ready, and it runs from `start` on. */
export interface GameChannel {
  /** Starts the game with the stream's first part, header and tables first. It plays the first
   * `opening` instructions out of sight, none without a number. */
  start(stream: Uint8Array, opening?: number): void
  /** Whether the game still plays out of sight. */
  opening(): boolean
  /** Appends the instructions of one more part. Throws when the replay slot has no room. */
  append(part: Uint8Array): void
  /** Asks the game to close its open menu `menu`. */
  close(menu: number): void
  /** The live block after the last frame. */
  mirror(): LiveMirror
  /** Whether the game played the END: the stream's last instruction. */
  finished(): boolean
  /** How many instructions of the stream the game has played. */
  played(): number
}

export class GameParts {
  game: GameChannel | undefined
  started = false
  /** The parts the game does not hold yet, the first one with the stream's header and tables. */
  private readonly waiting: Uint8Array[] = []
  /** The turn the game goes to as it starts, and how many instructions lead there. */
  private opening = { turn: 0, count: 0 }

  /** What the start waits for. */
  get missing(): 'part' | 'game' | undefined {
    if (this.waiting.length === 0) return 'part'
    return this.game === undefined ? 'game' : undefined
  }

  add(bytes: Uint8Array): void {
    this.waiting.push(bytes)
  }

  /** Goes to the turn of `late`, whose bytes take the place of the parts that wait. */
  goesTo({ turn, opening }: LatePart): void {
    this.waiting.length = 0
    this.opening = { turn, count: opening }
  }

  start(): void {
    const first = this.waiting.shift()
    if (first === undefined) return
    this.game?.start(first, this.opening.count)
    this.started = true
  }

  /** Writes the waiting parts into the running game. */
  hand(): void {
    for (const part of this.waiting.splice(0)) this.game?.append(part)
  }

  /** Where the game stands: `standing` finds the menu of a number that the battle still asks for,
   * and `menus` counts the ones the parts opened. */
  progress(standing: (number: number) => Menu | undefined, menus: number): EmeraldProgress {
    if (!this.started) return { phase: 'waiting' }
    // The game is over when it played the END, or stopped on a part it refused: the END comes
    // long after its part is appended, and a refused part may come before it.
    if (this.game?.finished() === true) return { phase: 'ended' }
    const mirror = this.game?.mirror()
    const menu = mirror?.state === 'open' ? standing(mirror.menu) : undefined
    if (menu !== undefined) return { phase: 'menu', menu: menus, rqid: menu.round.request.rqid }
    const { going } = this
    return { phase: 'playing', ...(going !== undefined && { going }) }
  }

  /** How many instructions the game has played; none before its start. */
  get played(): number {
    return this.game?.played() ?? 0
  }

  /** The turn the game is on its way to out of sight, or none. */
  get going(): number | undefined {
    const { started, opening, game } = this
    return started && opening.count > 0 && game?.opening() === true ? opening.turn : undefined
  }
}
