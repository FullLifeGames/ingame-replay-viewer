// Live play on the Emerald page (#193), without the page: the add-on hands in each message of the
// battle's server, and Emerald plays the battle in parts as it arrives. At the player's first
// request for a move the first part is fixed (emerald-start.ts); the game starts once it exists and
// the dump's module is ready, in either order. Each later request that opens a menu, and the
// battle's end, append a part. Parts are written as the messages come, outside the frame loop, since
// a hidden tab runs no frames; `tick` then looks at the live block each frame. The menus the game
// opens are the CHOOSEs of the parts (emerald-menus.ts). In a double each asked Pokémon gets a menu
// of its own, and the choice goes out after the last one (emerald-round.ts). A pick with no answer
// prints why and opens its menu again. A choice that the add-on or Showdown refused prints why and
// asks for each pick of the open request again. An error of the build, of the channel or in a
// message stops the play with its sentence.
// The battle's script comes from live-script.ts, which knows who stands under a Zoroark's disguise.
// Where the log leaves that open, the part waits for the request.
// A part has to end with CHOOSE or END, so the lines before a request that opens no menu wait for the
// next part while the foe decides.
import { type LivePart, type LiveStream, nextPart } from '../../gen3/live'
import { askedPlace } from '../../gen3/live-choose'
import { partySpecies } from '../../gen3/live-pick'
import { LiveScripts, type PosedScript } from '../../gen3/live-script'
import { type LiveBattle, NO_BATTLE, receive } from '../../live/battle'
import type { LiveChoice } from '../../live/choice'
import { ownStands } from '../../live/own-pick'
import { gen3Rows } from '../gen3-rows'
import type { NotShownRow } from '../not-shown-list'
import { SENT_LINE, showdownLine } from '../practice/live-said'
import { endedIn } from '../practice/live-state'
import type { LiveMirror } from '../wasm/live-channel'
import { menuLines } from './emerald-menu-line'
import { asksTheSame, EmeraldMenus, type Menu, placeOf, stepAfter } from './emerald-menus'
import { type Round, roundAt } from './emerald-round'
import { type Starter, startLive } from './emerald-start'
import { StatusLine } from './emerald-status'
import { addonLine, EMERALD, errorLine, UNREAD } from './emerald-words'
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

export interface EmeraldDeps extends Starter {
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

/** A menu to open: the next one of its round, or one again after `line`, which says why. */
interface Reopening {
  readonly line?: string | undefined
  readonly round: Round
  /** The refused request that Showdown sends anew: the menu waits while it is the open one. */
  readonly awaiting?: number | undefined
}

/** A refusal after which Showdown sends its request anew, such as a switch out of a trap that the
 * first request only hinted at. */
const ASKS_ANEW = '[Unavailable choice]'

class EmeraldPlayer {
  readonly choices: LiveChoice[] = []
  private battle: LiveBattle = NO_BATTLE
  /** The battle's room, whose ID names the format. */
  private room = ''
  private stopped: string | undefined
  private stream: LiveStream | undefined
  private readonly scripts = new LiveScripts()
  /** The battle's script, or none while the log leaves open who came in. */
  private script: PosedScript | undefined
  private game: GameChannel | undefined
  private started = false
  /** The parts the game does not hold yet, the first one with the stream's header and tables. */
  private readonly waiting: Uint8Array[] = []
  private readonly menus = new EmeraldMenus()
  /** What the game does not show of the lines its newest part holds. */
  private rows: readonly NotShownRow[] = []
  private readonly status: StatusLine
  /** The request a pick on Showdown answers (#247). */
  private ownRqid: number | undefined
  private reopening: Reopening | undefined
  /** The request that is answered, so that no menu opens for it: by a pick of the game that went
   * out and was not refused, or by the Showdown tab (`late`). */
  private handed: number | undefined
  private late = false
  private readonly deps: EmeraldDeps

  constructor(deps: EmeraldDeps) {
    this.deps = deps
    this.status = new StatusLine(deps.say)
  }

  receive(room: string, text: string): void {
    this.room = room
    if (this.stopped !== undefined) return
    // The battle keeps an error for the page to show; a new one is this message's own.
    const asked = this.battle.request?.rqid
    if (!this.read(text)) return
    const { error, request } = this.battle
    if (error !== undefined) this.refused(showdownLine(error), asked, error.startsWith(ASKS_ANEW))
    // The server sends its request again, as after a reload of the Showdown tab.
    if (this.late && /^\|request\|/m.test(text)) this.handed = undefined
    // The text of a refusal may bring the next request as well.
    if (error === undefined || request?.rqid !== asked) this.follow()
  }

  /** Reads a message of the server into the battle; one that the page cannot read stops the play. */
  private read(text: string): boolean {
    try {
      this.battle = receive({ ...this.battle, error: undefined }, text)
      return true
    } catch {
      this.unread()
      return false
    }
  }

  /** A message of the server that the page cannot read: the battle cannot go on here. */
  unread(): void {
    if (this.stopped !== undefined) return
    this.guarded(() => {
      throw new Error(UNREAD)
    })
  }

  rejoin(room: string, battle: LiveBattle): void {
    this.room = room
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
    this.status.forget()
    this.guarded(() => {
      this.launch()
    })
  }

  /** Takes the player's pick or closes a menu the battle left behind, then opens a menu again
   * where one is due. A refusal waits for this, or for the new request that Showdown sends. */
  tick(): void {
    if (this.stopped === undefined) this.status.opens(this.owned())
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
    this.status.say(EMERALD.late)
  }

  /** The request that a pick on Showdown answers, or none; the open menu stays as it is. */
  own(request: number | undefined): void {
    this.ownRqid = request
    if (!this.started || this.stopped !== undefined) return
    this.status.own(this.owned())
  }

  private owned(): boolean {
    return ownStands(this.ownRqid, this.battle.request?.rqid, this.handed)
  }

  /** Says that the pick went out, unless the battle moved on before the answer came. */
  private sent(): void {
    if (this.stopped !== undefined || this.handed === undefined) return
    if (this.handed === this.battle.request?.rqid) this.status.say(SENT_LINE)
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
      return { phase: 'menu', menu: this.menus.count, rqid: menu.round.request.rqid }
    }
    return { phase: 'playing' }
  }

  /** `run`, or the stop with its sentence when it throws. */
  private guarded(run: () => void): void {
    try {
      run()
    } catch (error) {
      this.stopped = errorLine(error, this.started)
      this.status.say(this.stopped)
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
        this.script = this.scripts.at(this.battle)
        const round = roundAt(this.battle, reopening?.round ?? this.menus.unspent?.round)
        const part = this.due(
          round,
          reopening?.round.log === round?.log ? reopening?.line : undefined,
        )
        if (part !== undefined) this.take(part, round)
        if (!this.started) this.launch()
      })
    }
    this.guarded(() => {
      this.watch()
    })
  }

  /** The part the battle asks for: its start, its next menu, a menu again after `why`, or its end. */
  private due(round: Round | undefined, why: string | undefined): LivePart | undefined {
    const { battle, stream, script } = this
    if (stream === undefined) return (this.deps.start ?? startLive)(battle, this.room)
    // The next request names who came in.
    if (script === undefined) return undefined
    if (round === undefined) {
      return endedIn(battle.log) === undefined ? undefined : nextPart(stream, script, undefined)
    }
    const { request, picks } = round
    if (this.standing(this.menus.count) !== undefined || request.rqid === this.handed) {
      return undefined
    }
    // Why a menu opens again comes before what the menu itself has to say.
    const line = why ?? menuLines(request, askedPlace(request, picks.length, picks) ?? 0).before
    return nextPart(stream, script, request, { line: this.printed(line), picks })
  }

  /** `line` as Emerald prints it, in the words of where the page stands. */
  private printed(line: string | undefined): string | undefined {
    return line === undefined ? undefined : (this.deps.words?.(line) ?? line)
  }

  private take(part: LivePart, round: Round | undefined): void {
    const { stream } = this
    if (round !== undefined && this.renewed(part, round)) return
    this.stream = part.stream
    this.rows = this.rowsOf(part)
    const own = part.stream.whole.at(-1)
    if (own?.op === 'choose' && round !== undefined) this.menus.add(own, round)
    const bytes = stream === undefined ? part.stream.bytes : part.part
    this.waiting.push(bytes)
    if (this.started) this.hand(part.stream.ended ? EMERALD.ended : EMERALD.playing)
  }

  private rowsOf({ fallbacks }: LivePart): NotShownRow[] {
    return gen3Rows(this.battle.log, this.script?.dropped ?? [], fallbacks)
  }

  /** Whether the last menu serves the request of `round` as well: Showdown sends a new request for a
   * decision it asked before, and `part` would open the same menu once more. */
  private renewed(part: LivePart, round: Round): boolean {
    const { stream } = this
    if (stream === undefined || !asksTheSame(stream, part)) return false
    return this.menus.renew(round)
  }

  /** Writes the waiting parts into the running game, and the list of what they do not show. */
  private hand(line: string): void {
    for (const part of this.waiting.splice(0)) this.game?.append(part)
    this.deps.notShown(this.rows)
    this.status.tell(line, this.owned())
  }

  /** Starts the game once the first part and the dump's module are there, and says what is missing
   * before. */
  private launch(): void {
    const { game } = this
    if (this.stopped !== undefined) return
    const [first] = this.waiting
    if (first === undefined) this.status.say(EMERALD.waiting)
    else if (game === undefined) this.status.say(EMERALD.noDump)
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

  private opened(number: number, { round: { request, picks }, choose }: Menu): void {
    if (!this.menus.firstSight(number)) return
    this.status.opened(menuLines(request, placeOf(choose), choose, picks).open, this.owned())
  }

  /** Closes a menu the battle left behind. The foe may still decide, so that no part follows: a
   * status line that asks for something in this menu goes with it. */
  private leave(game: GameChannel, number: number): void {
    this.menus.close(game, number)
    this.status.left()
  }

  /** Hands out the choice once each asked place has its pick, or opens the round's next menu, or the
   * same one again after a line that says why. */
  private answer(menu: Menu, mirror: LiveMirror): void {
    const { stream, script } = this
    if (stream === undefined || script === undefined) return
    const next = stepAfter(menu, mirror, partySpecies(stream.start, script))
    if ('picks' in next) {
      this.reopening = { line: next.line, round: { ...menu.round, picks: next.picks } }
      return
    }
    this.handed = menu.round.request.rqid
    this.late = false
    const choice = { press: this.choices.length + 1, choice: next.choice }
    this.choices.push(choice)
    this.deps.chose(choice)
  }

  /** The choice that went out was refused: its request needs each of its menus again, if it was the
   * open one, `asked`. With `anew` Showdown sends the request once more, and the menus wait for
   * that. */
  private refused(line: string, asked: number | undefined, anew = false): void {
    if (this.handed === undefined || this.handed !== asked || this.late) return
    this.handed = undefined
    this.status.refused()
    const { request, log } = this.battle
    if (request === undefined) return
    this.reopening = {
      line,
      round: { request, log, picks: [] },
      awaiting: anew ? asked : undefined,
    }
  }
}

/** The page's live play in Emerald. `receive` and `rejoin` take the battle from the add-on and
 * `answered` its answers; `picked` takes the game once the dump's module is ready, and the frame
 * loop calls `tick` after each frame. */
export function emeraldPlayer(deps: EmeraldDeps) {
  const player = new EmeraldPlayer(deps)
  return {
    receive: player.receive.bind(player),
    rejoin: player.rejoin.bind(player),
    answered: player.answered.bind(player),
    unread: player.unread.bind(player),
    own: player.own.bind(player),
    picked: player.picked.bind(player),
    tick: player.tick.bind(player),
    progress: () => player.progress(),
    choices: (): readonly LiveChoice[] => [...player.choices],
  }
}
