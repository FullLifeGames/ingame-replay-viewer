// The game page's side of the add-on, for Black 2 (#178) and Emerald (#193). Once the player
// presses Join my battle, each value of `irv-battle` goes through the link (link.ts) to the game:
// the new messages, or the battle to rejoin after a reload of the Showdown tab. Each pick of the
// game goes to the Showdown tab, and each answer back to the game, as does the request that a pick
// among Showdown's own buttons answers, and the one whose pick a Cancel there took back. The line
// for the Showdown tab (D3) says the tab's state, a refused or lost pick, a pick with no answer
// after 10 s, and a press that took no battle in two hours. At the battle's end it names the
// result, and the page lets the battle go. No DOM: each page draws the line itself.
import type { LiveBattle } from '../../live/battle.ts'
import type { LiveChoice, LiveReceiver } from '../../live/choice.ts'
import type { Claim } from '../../live/claim.ts'
import { type PickPlace, standingPick } from '../../live/own-pick.ts'
import { type BattleValue, storedBattle, WANTED_FOR } from '../../live/relay.ts'
import type { Addon } from '../addon/page.ts'
import { SAID, STATE_SAID } from '../practice/live-said.ts'
import { ANSWER_WAIT_MS, endedIn } from '../practice/live-state.ts'
import { answerFor, chosen, type Linked, linkOn, NO_LINK, unanswered } from './link.ts'

export interface JoinDeps {
  readonly addon: Addon
  readonly live: LiveReceiver & {
    rejoin: (room: string, battle: LiveBattle) => void
    /** The open request that a pick answers which the game did not hand out, or none (#247), and
     * where that was made (#270). */
    own: (request: number | undefined, place?: PickPlace) => void
    /** The request whose pick the player took back with Showdown's Cancel, or none (#260). */
    undone?: (request: number | undefined) => void
    /** A message of the battle that the page cannot read: the join has ended (#251). */
    unread?: () => void
  }
  /** Writes the line for the Showdown tab. */
  readonly say: (line: string) => void
  /** Writes the result line at the battle's end; `say` when absent. Emerald holds it until its game
   * is over. */
  readonly over?: (line: string) => void
  /** Calls `then` once, `ms` from now. */
  readonly wait: (ms: number, then: () => void) => void
}

export interface JoinedGame {
  /** Join my battle: the add-on lets the Showdown tab's battle out, and the game follows it. */
  join(): void
  /** The game's pick, for the Showdown tab. */
  chose(choice: LiveChoice): void
}

/** A Cancel the page heard of: its request, and the claim of the join it was heard under. */
interface Cancel {
  readonly request: number
  readonly claim: Claim | undefined
}

const sameJoin = (ours: Claim | undefined, theirs: Claim | undefined): boolean =>
  ours?.tab === theirs?.tab && ours?.joined === theirs?.joined

/**
 * The Cancel that stands after `value`, the battle of a tab that plays, or none while the tab does
 * not. The add-on names a Cancel to the join it was made after, so a closed, reloading or later
 * join that names none says nothing of it. It goes when its own join names none, as after a
 * refusal, and with a new pick on Showdown (#260). A pick that the server held at a later join
 * ends it too: the server says so after that Cancel, which it then never got (#270).
 */
function cancelAfter(cancel: Cancel | undefined, value: BattleValue | undefined) {
  if (value === undefined) return cancel
  const { undone, own, held, claim } = value
  if (undone !== undefined) return { request: undone, claim }
  const picked = own !== undefined || held !== undefined
  return picked || sameJoin(claim, cancel?.claim) ? undefined : cancel
}

/** The line for the Showdown tab: its state first, then a pick's fate. */
function lineOf(value: BattleValue, apart: boolean, note: string | undefined, silent: boolean) {
  if (value.state !== 'playing') return STATE_SAID[value.state]
  if (apart) return SAID.apart
  return note ?? (silent ? SAID.noAnswer : '')
}

class Joining {
  private link = NO_LINK
  private joined: boolean
  private ended = false
  /** A refused or lost pick's sentence, until the next pick or until the battle comes back. */
  private note: string | undefined
  /** The game's last press, and whether 10 s passed since it. */
  private pending: number | undefined
  private waited = false
  /** Counts the presses of Join my battle, and whether the last one lapsed without a battle. */
  private joins = 0
  private lapsed = false
  private cancel: Cancel | undefined
  private readonly deps: JoinDeps

  constructor(deps: JoinDeps) {
    this.deps = deps
    this.joined = storedBattle(deps.addon.battle()) !== undefined
  }

  join(): void {
    this.link = NO_LINK
    this.joined = true
    this.ended = false
    this.note = undefined
    this.pending = undefined
    this.lapsed = false
    this.cancel = undefined
    this.deps.addon.join()
    const press = ++this.joins
    this.deps.wait(WANTED_FOR, () => {
      if (this.joins !== press) return
      this.lapsed = true
      this.refresh()
    })
    this.refresh()
  }

  /** Follows the add-on's battle, then its answer: the battle first, so the game holds the
   * request an answer refers to. */
  refresh(): void {
    if (!this.joined || this.ended) return
    const value = storedBattle(this.deps.addon.battle())
    const linked = this.read(value)
    if (linked === undefined) return
    this.link = linked.link
    this.hand(linked)
    // Before the answers: the line of a pick the game sent goes over this one.
    this.onShowdown(linked.apart === true ? undefined : value)
    this.hear()
    const end = endedIn(this.link.battle.log)
    if (end === undefined) {
      this.deps.say(this.lineFor(value, linked.apart === true))
      return
    }
    this.ended = true
    ;(this.deps.over ?? this.deps.say)(end)
    this.deps.addon.leave()
  }

  /** What the link makes of `value`. A message that the page cannot read ends the join with its
   * sentence, since each later look would fail on the same message. */
  private read(value: BattleValue | undefined): Linked | undefined {
    try {
      return linkOn(this.link, value)
    } catch {
      this.ended = true
      this.deps.say(SAID.unread)
      this.deps.live.unread?.()
      this.deps.addon.leave()
      return undefined
    }
  }

  /** What the player did among Showdown's own buttons for the open request. */
  private onShowdown(value: BattleValue | undefined): void {
    const playing = value?.state === 'playing' ? value : undefined
    this.cancel = cancelAfter(this.cancel, playing)
    const undone = this.cancel?.request
    // Without a tab that plays, nothing says that the server still holds a choice.
    const pick = playing && standingPick(playing)
    this.deps.live.own(pick?.request, pick?.place)
    this.deps.live.undone?.(undone)
  }

  /** The line while the battle plays, or before the press took one. */
  private lineFor(value: BattleValue | undefined, apart: boolean): string {
    if (value === undefined) return this.lapsed ? SAID.lapsed : SAID.noBattle
    const silent = this.waited && this.pending !== undefined && unanswered(this.link, this.pending)
    return lineOf(value, apart, this.note, silent)
  }

  private hand({ link, feed, rejoin, lost }: Linked): void {
    const { live } = this.deps
    const room = link.room ?? ''
    for (const text of feed) live.receive(room, text)
    if (rejoin !== undefined) {
      // The battle is back: what a refusal said about the tab before no longer holds.
      this.note = undefined
      live.rejoin(room, rejoin)
    }
    if (lost === undefined) return
    this.note = SAID.lost
    live.answered(lost, 'lost')
  }

  private hear(): void {
    const sent = this.deps.addon.sent()
    if (sent === undefined) return
    const { link, answer } = answerFor(this.link, sent)
    this.link = link
    if (answer === undefined) return
    const { press, refusal } = answer
    this.deps.live.answered(press, refusal)
    if (refusal !== undefined && refusal !== 'late') this.note = SAID.refusals[refusal]
  }

  chose({ press, choice }: LiveChoice): void {
    // The Showdown tab may answer before `choose` returns; the refresh after `chosen` hears it.
    const taken = this.deps.addon.choose(choice)
    this.link = chosen(this.link, press, taken, choice)
    this.note = undefined
    this.pending = press
    this.waited = false
    this.deps.wait(ANSWER_WAIT_MS, () => {
      if (this.pending !== press) return
      this.waited = true
      this.refresh()
    })
    this.refresh()
  }
}

/** Joins the game to the add-on; it follows a battle the add-on holds when the page opens. */
export function joinGame(deps: JoinDeps): JoinedGame {
  const joining = new Joining(deps)
  deps.addon.onChange(() => {
    joining.refresh()
  })
  joining.refresh()
  return {
    join: () => {
      joining.join()
    },
    chose: (choice) => {
      joining.chose(choice)
    },
  }
}
