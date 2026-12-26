// The link between the add-on's relay and the game, Black 2 (#178) or Emerald (#193). The Showdown
// tab writes the battle's messages from its last join on into `irv-battle`; the link keeps what it
// handed the game and gives, for each new value, the messages to feed one by one, or the battle to
// rejoin after a reload of the Showdown tab. A rejoin carries the log the game played plus what the
// reloaded log adds, so a reload that adds nothing changes no log, and an open menu stays open.
// When the reloaded tab asks the request the game answered again and the server holds no choice,
// the game's pick never left: the link names that press as lost (D4). A value under another tab's
// claim or a later join is a reload too, even when its list equals the one fed. A takeover, another
// tab's claim with no later join (ADR 0011), brings no `|sentchoice|`, so after one only a press
// the add-on never answered counts as lost. It also maps the add-on's answers back to the game's
// presses. Pure: no DOM and no storage.
import { type LiveBattle, NO_BATTLE, receive } from '../../live/battle.ts'
import type { Claim } from '../../live/claim.ts'
import {
  type BattleValue,
  goesOn,
  sameBattle,
  type SentValue,
  tailAfter,
} from '../../live/relay.ts'

/** One press of the game as the add-on took it, and what became of it. */
interface Press {
  readonly game: number
  readonly addon: number
  /** The request the press answers. */
  readonly rqid: number
  /** `sent` and `refused` come from the add-on; `lost` from a rejoin. */
  readonly fate: 'open' | 'sent' | 'refused' | 'lost'
}

type Refusal = NonNullable<SentValue['refused']>

/** What the link handed the game. */
export interface LiveLink {
  readonly room?: string | undefined
  /** The relay's list the link follows. */
  readonly messages: readonly string[]
  /** The battle the game holds. */
  readonly battle: LiveBattle
  /** A reloaded list whose log is still shorter than the one played: the link waits. */
  readonly behind: boolean
  /** A rejoin with no request yet: the first request that comes judges the game's last press. */
  readonly rejoined: boolean
  /** The last reload was a takeover: its list cannot say whether the server holds a sent pick. */
  readonly takenOver: boolean
  readonly presses: readonly Press[]
  /** The claim of the last value the link followed. */
  readonly claim?: Claim | undefined
}

/** What one value of `irv-battle` asks of the page. */
export interface Linked {
  readonly link: LiveLink
  /** Each new message, for `receive`, in order. */
  readonly feed: readonly string[]
  /** The battle a reloaded Showdown tab sent again, for `rejoin`. */
  readonly rejoin?: LiveBattle
  /** The game's press the reloaded tab never sent. */
  readonly lost?: number
  /** The value follows another room than the game. */
  readonly apart?: true
}

/** The link before the first value. */
export const NO_LINK: LiveLink = {
  messages: [],
  battle: NO_BATTLE,
  behind: false,
  rejoined: false,
  takenOver: false,
  presses: [],
}

/** Whether `messages` is the list the link fed, with more or none after it. */
function goesOnList({ messages: fed }: LiveLink, messages: readonly string[]): boolean {
  const last = fed.length - 1
  if (last < 0) return true
  return messages.length > last && messages[0] === fed[0] && messages[last] === fed[last]
}

/** The game's last press, when the reloaded `battle` asks its request again with no choice. */
function lostPress(
  { presses, takenOver }: LiveLink,
  { request, choice }: LiveBattle,
): Press | undefined {
  const last = presses.at(-1)
  const open = last?.fate === 'open' || (last?.fate === 'sent' && !takenOver)
  return open && choice === undefined && request?.rqid === last.rqid ? last : undefined
}

/** The press `press` with its new fate. */
const withFate = (presses: readonly Press[], press: Press, fate: Press['fate']): Press[] =>
  presses.map((each) => (each === press ? { ...each, fate } : each))

/** A reloaded list: wait while its log is shorter than the one played, else rejoin. */
function reloaded(link: LiveLink, room: string, messages: readonly string[]): Linked {
  const rebuilt = messages.reduce(receive, NO_BATTLE)
  const played = link.battle.log
  const now = rebuilt.log
  if (goesOn(now, played) && !goesOn(played, now)) {
    return { link: { ...link, room, messages, behind: true }, feed: [] }
  }
  const follows = played !== '' && goesOn(played, now)
  if (follows && rebuilt.request === undefined && tailAfter(played, now) === '') {
    // The join alone, which adds nothing: its request follows in a message of its own, so the
    // game keeps the battle it holds, and that request judges the game's last press.
    return { link: { ...link, room, messages, behind: false, rejoined: true }, feed: [] }
  }
  const log = follows ? played + tailAfter(played, now) : now
  const battle = { ...rebuilt, log }
  const lost = lostPress(link, battle)
  const rejoined = battle.request === undefined
  const next = {
    ...link,
    room,
    messages,
    battle,
    behind: false,
    rejoined,
    presses: lostIn(link, lost),
  }
  return { link: next, feed: [], rejoin: battle, ...(lost && { lost: lost.game }) }
}

/** The presses with `lost` marked so. */
const lostIn = ({ presses }: LiveLink, lost: Press | undefined): readonly Press[] =>
  lost === undefined ? presses : withFate(presses, lost, 'lost')

/** The link after the new messages of the list it follows. After a rejoin, the server sends the
 * open request in a message of its own after the join, with `|sentchoice|` beside it when it holds
 * a choice: that first request judges the game's last press. */
function fedOn(link: LiveLink, room: string, messages: readonly string[]): Linked {
  const feed = messages.slice(link.messages.length)
  let { battle, rejoined } = link
  let lost: Press | undefined
  for (const text of feed) {
    battle = receive(battle, text)
    if (rejoined && battle.request !== undefined) {
      rejoined = false
      lost = lostPress(link, battle)
    }
  }
  const next = { ...link, room, messages, battle, rejoined, presses: lostIn(link, lost) }
  return { link: next, feed, ...(lost && { lost: lost.game }) }
}

/** Whether `claim` comes from another tab or a later join than the claim the link followed. */
const claimMoved = ({ claim: last }: LiveLink, claim: Claim | undefined): boolean =>
  last !== undefined && (claim?.tab !== last.tab || claim.joined !== last.joined)

/** Whether `claim` takes over: another tab's, with no later join than the claim the link followed. */
const tookOver = ({ claim: last }: LiveLink, claim: Claim | undefined): boolean =>
  last !== undefined && claim !== undefined && claim.tab !== last.tab && claim.joined <= last.joined

/** What the page does with a value of `irv-battle`: feed, rejoin, or nothing. A battle that became
 * private or public goes on under its room's new ID (#260). */
export function linkOn(link: LiveLink, value: BattleValue | undefined): Linked {
  const room = value?.room
  if (value === undefined || room === undefined) return { link, feed: [] }
  if (link.room !== undefined && !sameBattle(room, link.room))
    return { link, feed: [], apart: true }
  const { messages, claim } = value
  const reload = link.behind || claimMoved(link, claim) || !goesOnList(link, messages)
  const linked = reload
    ? reloaded({ ...link, takenOver: tookOver(link, claim) }, room, messages)
    : fedOn(link, room, messages)
  return { ...linked, link: { ...linked.link, claim } }
}

/** The link once the add-on took the game's press `game` as its press `addon`, with `choice`. */
export function chosen(link: LiveLink, game: number, addon: number, choice: string): LiveLink {
  const rqid = Number(choice.split('|')[1])
  return { ...link, presses: [...link.presses, { game, addon, rqid, fate: 'open' }] }
}

/** The game's press an answer of the add-on names, with its refusal; none for a press the link
 * does not know or one answered already. */
export function answerFor(
  link: LiveLink,
  { press, refused }: SentValue,
): { link: LiveLink; answer?: { press: number; refusal?: Refusal } } {
  const taken = link.presses.find(({ addon, fate }) => addon === press && fate === 'open')
  if (taken === undefined) return { link }
  const presses = withFate(link.presses, taken, refused === undefined ? 'sent' : 'refused')
  const answer = { press: taken.game, ...(refused !== undefined && { refusal: refused }) }
  return { link: { ...link, presses }, answer }
}

/** Whether the add-on has not answered the game's press `game` yet. */
export const unanswered = ({ presses }: LiveLink, game: number): boolean =>
  presses.some((press) => press.game === game && press.fate === 'open')
