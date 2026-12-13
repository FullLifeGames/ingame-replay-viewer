// Live play on the Emerald page (#193), without the page: the add-on hands in each message of the
// battle's server, and Emerald plays the battle in parts as it arrives. At the player's first
// request for a move the first part is fixed (emerald-start.ts); the game starts once it exists and
// the dump's module is ready, in either order. Each later request that opens a menu, and the
// battle's end, append a part. Parts are written as the messages come, outside the frame loop, since
// a hidden tab runs no frames; `tick` then looks at the live block each frame. The menus the game
// opens are the CHOOSEs of the parts, in order, so menu n is the n-th CHOOSE. The last one stands
// while its request is the open one and the player has not answered in it; any other menu closes by
// the close word as soon as it opens, and its pick goes nowhere. A pick with no answer, and one the
// add-on or Showdown refused, prints why and opens a menu for the open request again. An error of
// the build or of the channel stops the play with its sentence.
// A part has to end with CHOOSE or END, so the lines before a request that opens no menu wait for the
// next part: while the foe decides, and while the player picks whom Revival Blessing revives in the
// Showdown tab, which the status line asks for.
import type { Protocol } from '@pkmn/protocol'
import { Dex } from '@pkmn/dex'

import { asksRevival } from '../../gen3/live-choose'
import { type LivePart, type LiveStream, nextPart } from '../../gen3/live'
import { type GamePick, livePick } from '../../gen3/live-pick'
import type { Instruction } from '../../gen3/stream/instructions'
import type { LiveChoice } from '../../gen5/hook'
import { answerTo } from '../../live/answer'
import { type LiveBattle, NO_BATTLE, receive } from '../../live/battle'
import { buildBattleScript } from '../../script/build'
import type { BattleScript } from '../../script/events'
import { SAID, showdownLine } from '../practice/live-said'
import { endedIn } from '../practice/live-state'
import type { LiveMirror } from '../wasm/live-channel'
import { startLive } from './emerald-start'
import { addonLine, BAG_LINE, EMERALD, errorLine, RUN_LINE } from './emerald-words'

/** The game as the player needs it; its module is ready, and it runs from `start` on. */
export interface GameChannel {
  /** Starts the game with the stream's first part, header and tables first. */
  start(stream: Uint8Array): void
  /** Appends the instructions of one more part. Throws when the replay slot has no room. */
  append(part: Uint8Array): void
  /** Asks the game to close its open menu `menu`. */
  close(menu: number): void
  /** The live block after the last frame. */
  mirror(): LiveMirror
  /** Whether the game played the END: the stream's last instruction. */
  finished(): boolean
}

export interface EmeraldDeps {
  /** Writes the page's status line. */
  readonly say: (line: string) => void
  /** Takes each choice as the player makes it, for the add-on. */
  readonly chose: (choice: LiveChoice) => void
}

/** Where live play stands: before the game starts, playing a part, a menu open for the request
 * `rqid`, the END appended, or a stop with its sentence. */
type EmeraldProgress =
  | { readonly phase: 'waiting' | 'playing' | 'ended' }
  | { readonly phase: 'menu'; readonly menu: number; readonly rqid: number }
  | { readonly phase: 'stopped'; readonly stopped: string }

type Choose = Extract<Instruction, { op: 'choose' }>

/** One CHOOSE of the stream. */
interface Menu {
  readonly choose: Choose
  request: Protocol.Request
  /** The player answered in it, or the page asked to close it. */
  spent: boolean
}

/** A menu to open again, and why, for the log `log` alone. */
interface Reopening {
  readonly line?: string | undefined
  readonly log: string
  /** The refused request that Showdown sends anew: the menu waits while it is the open one. */
  readonly awaiting?: number | undefined
}

/** A refusal after which Showdown sends its request anew, such as a switch out of a trap that the
 * first request only hinted at. */
const ASKS_ANEW = '[Unavailable choice]'

/** Whether `part` adds nothing but a CHOOSE equal to the last one. */
const asksTheSame = ({ whole }: LiveStream, next: LivePart): boolean =>
  next.stream.whole.length === whole.length + 1 &&
  JSON.stringify(next.stream.whole.at(-1)) === JSON.stringify(whole.at(-1))

class EmeraldPlayer {
  readonly choices: LiveChoice[] = []
  private battle: LiveBattle = NO_BATTLE
  private stopped: string | undefined
  private stream: LiveStream | undefined
  private built: { readonly log: string; readonly script: BattleScript } | undefined
  private game: GameChannel | undefined
  private started = false
  /** The parts the game does not hold yet, the first one with the stream's header and tables. */
  private readonly waiting: Uint8Array[] = []
  private readonly menus: Menu[] = []
  /** The last menu the page saw open, and the last one it asked to close. */
  private seen = 0
  private closing = 0
  /** The status line the player wrote last. */
  private line: string | undefined
  private reopening: Reopening | undefined
  /** The request whose answer went out and was not refused. */
  private handed: number | undefined
  private readonly deps: EmeraldDeps

  constructor(deps: EmeraldDeps) {
    this.deps = deps
  }

  receive(text: string): void {
    if (this.stopped !== undefined) return
    // The battle keeps an error for the page to show; a new one is this message's own.
    const asked = this.battle.request?.rqid
    this.battle = receive({ ...this.battle, error: undefined }, text)
    const { error, request } = this.battle
    if (error !== undefined) this.refused(showdownLine(error), asked, error.startsWith(ASKS_ANEW))
    // The text of a refusal may bring the next request as well.
    if (error === undefined || request?.rqid !== asked) this.follow()
  }

  rejoin(battle: LiveBattle): void {
    if (this.stopped !== undefined) return
    this.battle = battle
    // The refusal was the old tab's, and no new request may follow it here.
    if (this.reopening !== undefined) this.reopening = { ...this.reopening, awaiting: undefined }
    this.follow()
  }

  picked(game: GameChannel): void {
    if (this.started) return
    this.game = game
    this.line = undefined
    this.guarded(() => {
      this.launch()
    })
  }

  /** Takes the player's pick or closes a menu the battle left behind, then opens a menu again
   * where one is due. A refusal waits for this, or for the new request that Showdown sends. */
  tick(): void {
    this.guarded(() => {
      this.watch()
    })
    if (this.reopening !== undefined) this.follow()
  }

  answered(press: number, refusal?: string): void {
    if (refusal === undefined || press !== this.choices.length) return
    if (refusal !== 'late') {
      this.refused(addonLine(refusal), this.battle.request?.rqid)
      return
    }
    if (this.stopped !== undefined) return
    // The Showdown tab holds a newer request, which its next message brings.
    this.handed = undefined
    this.say(this.revives() ? EMERALD.revive : EMERALD.late)
  }

  progress(): EmeraldProgress {
    if (this.stopped !== undefined) return { phase: 'stopped', stopped: this.stopped }
    if (!this.started) return { phase: 'waiting' }
    // The game is over when it played the END, or stopped on a part it refused: the END comes
    // long after its part is appended, and a refused part may come before it.
    if (this.game?.finished() === true) return { phase: 'ended' }
    const mirror = this.game?.mirror()
    const menu = mirror?.state === 'open' ? this.standing(mirror.menu) : undefined
    if (menu !== undefined) {
      return { phase: 'menu', menu: this.menus.length, rqid: menu.request.rqid }
    }
    return { phase: 'playing' }
  }

  /** Writes a new status line once, so a line the page wrote since stays until the next one. */
  private say(line: string): void {
    if (line === this.line) return
    this.line = line
    this.deps.say(line)
  }

  /** `run`, or the stop with its sentence when it throws. */
  private guarded(run: () => void): void {
    try {
      run()
    } catch (error) {
      this.stopped = errorLine(error, this.started)
      this.say(this.stopped)
    }
  }

  /** Appends the part the battle asks for now, then looks at the game's menu. */
  private follow(): void {
    const { reopening } = this
    if (reopening?.awaiting !== undefined && reopening.awaiting === this.battle.request?.rqid)
      return
    this.reopening = undefined
    if (this.stopped === undefined) {
      this.guarded(() => {
        const part = this.due(reopening)
        if (part !== undefined) this.take(part)
        if (!this.started) this.launch()
        else if (part === undefined && this.revives()) this.say(EMERALD.revive)
      })
    }
    this.guarded(() => {
      this.watch()
    })
  }

  /** The part the battle asks for: its start, its next menu, the menu again, or its end. */
  private due(reopening?: Reopening): LivePart | undefined {
    const { battle, stream } = this
    if (stream === undefined) return startLive(battle)
    const { log, request } = battle
    if (request === undefined) {
      return endedIn(log) === undefined ? undefined : nextPart(stream, this.script(), request)
    }
    if (this.standing(this.menus.length) !== undefined || request.rqid === this.handed) {
      return undefined
    }
    const line = reopening?.log === log ? reopening.line : undefined
    return nextPart(stream, this.script(), request, line)
  }

  private script(): BattleScript {
    const { log, player } = this.battle
    if (this.built?.log !== log) this.built = { log, script: buildBattleScript(log, player) }
    return this.built.script
  }

  private take(part: LivePart): void {
    const { request } = this.battle
    const { stream } = this
    if (request !== undefined && this.renewed(part, request)) return
    this.stream = part.stream
    const own = part.stream.whole.at(-1)
    if (own?.op === 'choose' && request !== undefined) {
      this.menus.push({ choose: own, request, spent: false })
    }
    this.waiting.push(stream === undefined ? part.stream.bytes : part.part)
    if (this.started) this.hand(part.stream.ended ? EMERALD.ended : EMERALD.playing)
  }

  /** Whether the last menu serves `request` as well: Showdown sends a new request for a decision it
   * asked before, and `part` would open the same menu once more. */
  private renewed(part: LivePart, request: Protocol.Request): boolean {
    const { stream } = this
    const last = this.menus.at(-1)
    if (stream === undefined || last?.spent !== false || !asksTheSame(stream, part)) return false
    last.request = request
    return true
  }

  /** Writes the waiting parts into the running game. */
  private hand(line: string): void {
    for (const part of this.waiting.splice(0)) this.game?.append(part)
    this.say(this.revives() ? EMERALD.revive : line)
  }

  /** Whether Showdown waits for a Pokémon to revive, which the player picks in the Showdown tab. */
  private revives(): boolean {
    const { request } = this.battle
    return request !== undefined && asksRevival(request)
  }

  /** Starts the game once the first part and the dump's module are there, and says what is missing
   * before. */
  private launch(): void {
    const { game } = this
    if (this.stopped !== undefined) return
    const [first] = this.waiting
    if (first === undefined) this.say(EMERALD.waiting)
    else if (game === undefined) this.say(EMERALD.noDump)
    else {
      this.waiting.shift()
      game.start(first)
      this.started = true
      this.hand(this.stream?.ended === true ? EMERALD.ended : EMERALD.starting)
    }
  }

  /** Menu `number` while the player may answer in it: the last one, its request still open. */
  private standing(number: number): Menu | undefined {
    const menu = this.menus[number - 1]
    if (this.stopped !== undefined || number !== this.menus.length || menu?.spent !== false) {
      return undefined
    }
    return menu.request.rqid === this.battle.request?.rqid ? menu : undefined
  }

  private watch(): void {
    const { game } = this
    if (game === undefined || !this.started) return
    const mirror = game.mirror()
    if (mirror.state === 'idle') return
    const menu = this.standing(mirror.menu)
    if (menu === undefined) {
      if (mirror.state === 'open') this.close(game, mirror.menu)
    } else if (mirror.state === 'ended') {
      menu.spent = true
      this.answer(menu, mirror)
    } else this.opened(mirror.menu)
  }

  private opened(menu: number): void {
    if (this.seen === menu) return
    this.seen = menu
    this.say(EMERALD.playing)
  }

  /** Writes the close word for a menu, once. */
  private close(game: GameChannel, number: number): void {
    if (this.closing === number) return
    this.closing = number
    const menu = this.menus[number - 1]
    if (menu !== undefined) menu.spent = true
    game.close(number)
  }

  /** Hands out the answer to the player's pick, or opens the menu again and says why. */
  private answer(menu: Menu, { end, slot, tera }: LiveMirror): void {
    if (end === 'move') this.pick(menu, { kind: 'move', place: slot }, tera)
    else if (end === 'switch') this.pick(menu, { kind: 'switch', slot }, false)
    else if (end === 'bag') this.reopen(BAG_LINE)
    else if (end === 'run') this.reopen(RUN_LINE)
    else this.reopen()
  }

  private pick({ request, choose }: Menu, pick: GamePick, tera: boolean): void {
    const { near } = this.script().teams
    const species = near.map(({ species }) => Dex.species.get(species).baseSpecies)
    const asked = livePick(request, pick, { species, order: choose.order })
    const answer = answerTo(request, { ...asked, tera })
    if ('reason' in answer) {
      this.reopen(SAID.reasons[answer.reason])
      return
    }
    this.handed = request.rqid
    const choice = { press: this.choices.length + 1, choice: answer.choice }
    this.choices.push(choice)
    this.deps.chose(choice)
  }

  /** The choice that went out was refused: its request needs a menu again, if it was the open one,
   * `asked`. With `anew` Showdown sends the request once more, and the menu waits for that. */
  private refused(line: string, asked: number | undefined, anew = false): void {
    if (this.handed === undefined || this.handed !== asked) return
    this.handed = undefined
    this.reopen(line, anew ? asked : undefined)
  }

  private reopen(line?: string, awaiting?: number): void {
    this.reopening = { line, log: this.battle.log, awaiting }
  }
}

/** The page's live play in Emerald. `receive` and `rejoin` take the battle from the add-on and
 * `answered` its answers; `picked` takes the game once the dump's module is ready, and the frame
 * loop calls `tick` after each frame. */
export function emeraldPlayer(deps: EmeraldDeps) {
  const player = new EmeraldPlayer(deps)
  return {
    receive: (_room: string, text: string) => {
      player.receive(text)
    },
    rejoin: (_room: string, battle: LiveBattle) => {
      player.rejoin(battle)
    },
    answered: (press: number, refusal?: string) => {
      player.answered(press, refusal)
    },
    picked: (game: GameChannel) => {
      player.picked(game)
    },
    tick: () => {
      player.tick()
    },
    progress: () => player.progress(),
    choices: (): readonly LiveChoice[] => [...player.choices],
  }
}
