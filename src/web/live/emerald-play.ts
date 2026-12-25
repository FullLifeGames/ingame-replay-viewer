// Live play on the Emerald page (#193), without the page: the add-on hands in each message of the
// battle's server, and Emerald plays the battle in parts as it arrives. At the player's first
// request for a move the first part is fixed (emerald-start.ts); the game starts once it exists and
// the dump's module is ready, in either order. Each later request that opens a menu, and the
// battle's end, append a part. Parts are written as the messages come, outside the frame loop, since
// a hidden tab runs no frames; `tick` then looks at the live block each frame. The menus the game
// opens are the CHOOSEs of the parts (emerald-menus.ts). A pick with no answer, and one the
// add-on or Showdown refused, prints why and opens a menu for the open request again. An error of
// the build or of the channel stops the play with its sentence.
// A part has to end with CHOOSE or END, so the lines before a request that opens no menu wait for the
// next part while the foe decides.
import type { Protocol } from '@pkmn/protocol'

import { type LivePart, type LiveStream, nextPart } from '../../gen3/live'
import { type LiveBattle, NO_BATTLE, receive } from '../../live/battle'
import type { LiveChoice } from '../../live/choice'
import { ownStands } from '../../live/own-pick'
import { buildBattleScript } from '../../script/build'
import type { BattleScript } from '../../script/events'
import { gen3Rows } from '../gen3-rows'
import type { NotShownRow } from '../not-shown-list'
import { OWN_LINE, SENT_LINE, showdownLine } from '../practice/live-said'
import { endedIn } from '../practice/live-state'
import type { LiveMirror } from '../wasm/live-channel'
import { menuLines } from './emerald-menu-line'
import { asksTheSame, EmeraldMenus, type Menu, pickedIn } from './emerald-menus'
import { startLive } from './emerald-start'
import { addonLine, EMERALD, errorLine } from './emerald-words'
import type { Words } from './room-words'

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
  /** Takes what the battle does not show so far, with each part the game gets (#231). */
  readonly notShown: (rows: readonly NotShownRow[]) => void
  /** The words of where the page stands, for a line that Emerald prints; as it stands without. */
  readonly words?: Words | undefined
}

/** Where live play stands: before the game starts, playing a part, a menu open for the request
 * `rqid`, the END appended, or a stop with its sentence. */
type EmeraldProgress =
  | { readonly phase: 'waiting' | 'playing' | 'ended' }
  | { readonly phase: 'menu'; readonly menu: number; readonly rqid: number }
  | { readonly phase: 'stopped'; readonly stopped: string }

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
  private readonly menus = new EmeraldMenus()
  /** What the game does not show of the lines its newest part holds. */
  private rows: readonly NotShownRow[] = []
  /** The status line the player wrote last, and the one the last menu it saw open asked for. */
  private line: string | undefined
  private menuLine: string | undefined
  /** The request a pick on Showdown answers (#247), and the line that stands without one. */
  private ownRqid: number | undefined
  private under: string = EMERALD.playing
  private reopening: Reopening | undefined
  /** The request that is answered, so that no menu opens for it: by a pick of the game that went
   * out and was not refused, or by the Showdown tab (`late`). */
  private handed: number | undefined
  private late = false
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
    // The server sends its request again, as after a reload of the Showdown tab.
    if (this.late && /^\|request\|/m.test(text)) this.handed = undefined
    // The text of a refusal may bring the next request as well.
    if (error === undefined || request?.rqid !== asked) this.follow()
  }

  rejoin(battle: LiveBattle): void {
    if (this.stopped !== undefined) return
    this.battle = battle
    if (this.late) this.handed = undefined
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
    // The game shows its opening by now. A stop's sentence stays.
    const opens = this.stopped === undefined && this.under === EMERALD.starting
    if (opens) this.tell(EMERALD.playing)
    this.guarded(() => {
      this.watch()
    })
    if (this.reopening !== undefined) this.follow()
  }

  answered(press: number, refusal?: string): void {
    if (press !== this.choices.length) return
    if (refusal === undefined) {
      this.sent()
      return
    }
    if (refusal !== 'late') {
      this.refused(addonLine(refusal), this.battle.request?.rqid)
      return
    }
    if (this.stopped !== undefined) return
    // The Showdown tab holds a newer request, which its next message brings.
    this.late = true
    this.say(EMERALD.late)
  }

  /** The request that a pick on Showdown answers, or none; the open menu stays as it is. */
  own(request: number | undefined): void {
    this.ownRqid = request
    if (!this.started || this.stopped !== undefined) return
    if (this.owned()) this.say(OWN_LINE)
    else if (this.line === OWN_LINE) this.say(this.under)
  }

  private owned(): boolean {
    return ownStands(this.ownRqid, this.battle.request?.rqid, this.handed)
  }

  /** Writes `line`, or the line of a pick on Showdown over it. */
  private tell(line: string): void {
    this.under = line
    this.say(this.owned() ? OWN_LINE : line)
  }

  /** Says that the pick went out, unless the battle moved on before the answer came. */
  private sent(): void {
    if (this.stopped !== undefined || this.handed === undefined) return
    if (this.handed === this.battle.request?.rqid) this.say(SENT_LINE)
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
      return { phase: 'menu', menu: this.menus.count, rqid: menu.request.rqid }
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
    if (this.standing(this.menus.count) !== undefined || request.rqid === this.handed) {
      return undefined
    }
    // Why a menu opens again comes before what the menu itself has to say.
    const line = (reopening?.log === log ? reopening.line : undefined) ?? menuLines(request).before
    return nextPart(stream, this.script(), request, this.printed(line))
  }

  /** `line` as Emerald prints it, in the words of where the page stands. */
  private printed(line: string | undefined): string | undefined {
    return line === undefined ? undefined : (this.deps.words?.(line) ?? line)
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
    this.rows = gen3Rows(this.battle.log, this.script().dropped, part.fallbacks)
    const own = part.stream.whole.at(-1)
    if (own?.op === 'choose' && request !== undefined) {
      this.menus.add(own, request)
    }
    this.waiting.push(stream === undefined ? part.stream.bytes : part.part)
    if (this.started) this.hand(part.stream.ended ? EMERALD.ended : EMERALD.playing)
  }

  /** Whether the last menu serves `request` as well: Showdown sends a new request for a decision it
   * asked before, and `part` would open the same menu once more. */
  private renewed(part: LivePart, request: Protocol.Request): boolean {
    const { stream } = this
    if (stream === undefined || !asksTheSame(stream, part)) return false
    return this.menus.renew(request)
  }

  /** Writes the waiting parts into the running game, and the list of what they do not show. */
  private hand(line: string): void {
    for (const part of this.waiting.splice(0)) this.game?.append(part)
    this.deps.notShown(this.rows)
    this.tell(line)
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

  private standing(number: number): Menu | undefined {
    if (this.stopped !== undefined) return undefined
    return this.menus.standing(number, this.battle.request?.rqid)
  }

  private watch(): void {
    const { game } = this
    if (game === undefined || !this.started) return
    const mirror = game.mirror()
    if (mirror.state === 'idle') return
    const menu = this.standing(mirror.menu)
    if (menu === undefined) {
      if (mirror.state === 'open') this.leave(game, mirror.menu)
    } else if (mirror.state === 'ended') {
      menu.spent = true
      this.answer(menu, mirror)
    } else this.opened(mirror.menu, menu)
  }

  private opened(number: number, { request }: Menu): void {
    if (!this.menus.firstSight(number)) return
    this.menuLine = menuLines(request).open
    this.tell(this.menuLine ?? EMERALD.playing)
  }

  /** Closes a menu the battle left behind. The foe may still decide, so that no part follows: a
   * status line that asks for something in this menu goes with it. */
  private leave(game: GameChannel, number: number): void {
    this.menus.close(game, number)
    if (this.under === this.menuLine) this.under = EMERALD.playing
    if (this.line !== undefined && this.line === this.menuLine) this.say(EMERALD.playing)
  }

  /** Hands out the answer to the player's pick, or opens the menu again and says why. */
  private answer(menu: Menu, mirror: LiveMirror): void {
    const picked = pickedIn(menu, mirror, this.script().teams.near)
    if ('line' in picked) {
      this.reopen(picked.line)
      return
    }
    this.handed = menu.request.rqid
    this.late = false
    const choice = { press: this.choices.length + 1, choice: picked.choice }
    this.choices.push(choice)
    this.deps.chose(choice)
  }

  /** The choice that went out was refused: its request needs a menu again, if it was the open one,
   * `asked`. With `anew` Showdown sends the request once more, and the menu waits for that. */
  private refused(line: string, asked: number | undefined, anew = false): void {
    if (this.handed === undefined || this.handed !== asked || this.late) return
    this.handed = undefined
    if (this.line === SENT_LINE) this.say(EMERALD.playing)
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
    own: (request: number | undefined) => {
      player.own(request)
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
