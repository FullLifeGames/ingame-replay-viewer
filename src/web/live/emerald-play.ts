// Live play on the Emerald page (#193), without the page: the add-on hands in each message of the
// battle's server, and Emerald plays the battle in parts as it arrives. At the player's first
// request for a move the first part is fixed (emerald-start.ts); the game starts once it exists and
// the dump's module is ready, in either order. Each later request that opens a menu or says to
// wait, and the battle's end, append a part. Parts are written as the messages come, outside the
// frame loop, since a hidden tab runs no frames; `tick` then looks at the live block each frame. The
// menus the game opens are the CHOOSEs of the parts (emerald-menus.ts). In a double each asked
// Pokémon gets a menu of its own, and the choice goes out after the last one (emerald-round.ts). A
// pick with no answer prints why and opens its menu again. A choice that the add-on or Showdown
// refused prints why and asks for each pick of the open request again. An error of the build, of the
// channel or in a message stops the play with its sentence.
// The battle's script comes from live-script.ts, which knows who stands under a Zoroark's disguise.
// Where the log leaves that open, the part waits for the request.
// A request that says to wait, as after a knock-out of the foe or its U-turn, gives a part that ends
// with PART_END: the game plays what Showdown sent, and the status line says that the other player
// picks (#265). The next part goes on from there.
import { type LivePart, type LiveStream, nextPart } from '../../gen3/live'
import { askedPlace } from '../../gen3/live-choose'
import { partySpecies } from '../../gen3/live-pick'
import { LiveScripts, type PosedScript } from '../../gen3/live-script'
import { type LiveBattle, NO_BATTLE, receive } from '../../live/battle'
import type { LiveChoice } from '../../live/choice'
import { isLate } from '../../live/first-request'
import { ownStands, type PickPlace } from '../../live/own-pick'
import { gen3Rows } from '../gen3-rows'
import type { NotShownRow } from '../not-shown-list'
import { showdownLine } from '../practice/live-said'
import { endedIn } from '../practice/live-state'
import type { LiveMirror } from '../wasm/live-channel'
import { menuLines, openLine } from './emerald-menu-line'
import { asksTheSame, EmeraldMenus, type Menu, placeOf, stepAfter } from './emerald-menus'
import { type GameChannel, GameParts } from './emerald-parts'
import { type Round, roundAt } from './emerald-round'
import { LateStart, missingLine } from './emerald-late'
import type { EmeraldDeps, EmeraldProgress, Reopening } from './emerald-page'
import { startLive } from './emerald-start'
import { playingLine, StatusLine } from './emerald-status'
import { addonLine, EMERALD, errorLine, UNREAD } from './emerald-words'
import { keepFirst } from './first-kept'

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
  private readonly lateStart: LateStart
  /** The battle's script, or none while the log leaves open who came in. */
  private script: PosedScript | undefined
  private readonly parts = new GameParts()
  private readonly menus = new EmeraldMenus()
  /** What the game does not show of the lines its newest part holds. */
  private rows: readonly NotShownRow[] = []
  private readonly status: StatusLine
  /** The request a pick on Showdown answers (#247). */
  private ownRqid: number | undefined
  private ownPlace: PickPlace = 'showdown'
  private reopening: Reopening | undefined
  /** The request that is answered, so that no menu opens for it: by a pick of the game that went
   * out and was not refused, or by the Showdown tab (`late`). */
  private handed: number | undefined
  private late = false
  private readonly deps: EmeraldDeps

  constructor(deps: EmeraldDeps) {
    this.deps = deps
    this.status = new StatusLine(deps.say)
    this.lateStart = new LateStart(deps, this.scripts)
  }

  receive(room: string, text: string): void {
    this.room = room
    if (this.stopped !== undefined) return
    // The battle keeps an error for the page to show; a new one is this message's own.
    const asked = this.battle.request?.rqid
    if (!this.read(text)) return
    this.keep()
    const { error, request } = this.battle
    if (error !== undefined) this.refused(showdownLine(error), asked, error.startsWith(ASKS_ANEW))
    // The server sends its request again, as after a reload of the Showdown tab.
    if (this.late && /^\|request\|/m.test(text)) this.handed = undefined
    // The text of a refusal may bring the next request as well.
    if (error === undefined || request?.rqid !== asked) this.follow()
  }

  private keep(): void {
    if (this.deps.kept) keepFirst(this.deps.kept, this.room, this.battle)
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
    this.keep()
    if (this.late) this.handed = undefined
    // The refusal was the old tab's, and no new request may follow it here.
    if (this.reopening !== undefined) this.reopening = { ...this.reopening, awaiting: undefined }
    this.follow()
  }

  picked(game: GameChannel): void {
    if (this.parts.started) return
    this.parts.game = game
    this.status.forget()
    this.guarded(this.launch.bind(this))
  }

  /** Takes the player's pick or closes a menu the battle left behind, then opens a menu again
   * where one is due. A refusal waits for this, or for the new request that Showdown sends. */
  tick(): void {
    if (this.stopped === undefined && this.parts.going === undefined)
      this.status.opens(this.playingLine(), this.owned())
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
  own(request: number | undefined, place: PickPlace = 'showdown'): void {
    this.ownRqid = request
    this.ownPlace = place
    if (!this.parts.started || this.stopped !== undefined) return
    this.status.own(this.owned())
  }

  /** The request whose pick the player took back on Showdown, or none. The game's menu stays
   * closed: the next pick is made there. */
  undone(request: number | undefined): void {
    if (!this.parts.started || this.stopped !== undefined) return
    const open = this.battle.request?.rqid
    this.status.takenBack(request !== undefined && request === open && request === this.handed)
  }

  /** Where the pick was made that stands for the open request, or none. */
  private owned(): PickPlace | undefined {
    const stands = ownStands(this.ownRqid, this.battle.request?.rqid, this.handed)
    return stands ? this.ownPlace : undefined
  }

  /** Says that the pick went out, unless the battle moved on before the answer came. */
  private sent(): void {
    if (this.stopped !== undefined || this.handed === undefined) return
    if (this.handed === this.battle.request?.rqid) this.status.sent()
  }

  progress(): EmeraldProgress {
    if (this.stopped !== undefined) return { phase: 'stopped', stopped: this.stopped }
    return this.parts.progress((number) => this.standing(number), this.menus.count)
  }

  /** `run`, or the stop with its sentence when it throws. */
  private guarded(run: () => void): void {
    try {
      run()
    } catch (error) {
      this.stopped = errorLine(error, this.parts.started)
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
        if (!this.parts.started && isLate(this.battle)) this.startLate()
        else this.go(reopening)
      })
    }
    this.guarded(() => {
      this.watch()
    })
  }

  /** Takes the part the battle asks for now, and starts the game once it can. */
  private go(reopening: Reopening | undefined): void {
    this.script = this.scripts.at(this.battle)
    const round = roundAt(this.battle, reopening?.round ?? this.menus.unspent?.round)
    const part = this.due(round, reopening?.round.log === round?.log ? reopening?.line : undefined)
    if (part !== undefined) this.take(part, round)
    if (!this.parts.started) this.launch()
  }

  /** Before the game started in a battle past turn 1: one part to its newest turn, in place of the
   * parts so far. */
  private startLate(): void {
    const { battle, room } = this
    const late = this.lateStart.part({ battle, room })
    if (late !== undefined) {
      const { part, script } = late
      this.script = script
      this.stream = undefined
      this.menus.forget()
      this.parts.goesTo(part)
      this.take(part, roundAt(battle, undefined))
    }
    this.launch()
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
    this.lateStart.heard(part.stream)
    this.rows = gen3Rows(this.battle.log, this.script?.dropped ?? [], part.fallbacks)
    const own = part.stream.whole.at(-1)
    if (own?.op === 'choose' && round !== undefined) this.menus.add(own, round)
    const bytes = stream === undefined ? part.stream.bytes : part.part
    this.parts.add(bytes)
    if (this.parts.started) this.hand(this.playingLine())
  }

  /** The line while the game plays the stream so far, with `plays` for a turn in sight. */
  private playingLine(plays: string = EMERALD.playing): string {
    return playingLine(this.stream, this.parts.going, plays, this.parts.played)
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
    this.parts.hand()
    this.deps.notShown(this.rows)
    this.status.tell(line, this.owned())
  }

  /** Starts the game once the first part and the dump's module are there, and says what is missing
   * before. */
  private launch(): void {
    if (this.stopped !== undefined) return
    const { missing } = this.parts
    if (missing !== undefined) {
      this.status.say(missingLine(this.battle, missing, this.parts.game !== undefined))
      return
    }
    this.parts.start()
    this.hand(this.playingLine(EMERALD.starting))
  }

  private standing(number: number): Menu | undefined {
    if (this.stopped !== undefined) return undefined
    return this.menus.standing(number, this.battle.request?.rqid)
  }

  private watch(): void {
    const { game, started } = this.parts
    if (game === undefined || !started) return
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
    this.status.opened(openLine(request, placeOf(choose), choose, picks), this.owned())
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
    // The menu's line goes: nothing is left to pick there.
    this.status.left()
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
    undone: player.undone.bind(player),
    picked: player.picked.bind(player),
    tick: player.tick.bind(player),
    progress: () => player.progress(),
    choices: (): readonly LiveChoice[] => [...player.choices],
  }
}
