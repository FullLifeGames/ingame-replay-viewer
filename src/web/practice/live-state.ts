// What our live page shows: the battle it rebuilds from the add-on's messages, the sentence for
// the battle's state, the picks of the open request, and the answer to the last press. Pure apart
// from the add-on it takes; live.ts draws it.

import type { Protocol } from '@pkmn/protocol'

import { answerTo } from '../../live/answer'
import type { PlayerPick } from '../../live/answer'
import { NO_BATTLE, receive } from '../../live/battle'
import type { LiveBattle } from '../../live/battle'
import { ownStands, type StandingPick, standingPick } from '../../live/own-pick'
import { goesOn } from '../../live/relay'
import type { BattleValue, SentValue } from '../../live/relay'
import type { Addon } from '../addon/page'
import { PICK_LINES, SAID, STATE_SAID } from './live-said'

/** How long the page waits for the Showdown tab's answer to a press. */
export const ANSWER_WAIT_MS = 10_000

/** A press the add-on took: its number, the request it answers, and when. */
interface Pressed {
  readonly press: number
  readonly rqid: number
  readonly at: number
}

export interface LivePage {
  /** The player pressed "Join my battle", or the add-on held a battle when the page opened. */
  readonly joined: boolean
  /** The log the page has shown: a log after a reload must begin with it. */
  readonly played: string
  readonly battle: LiveBattle
  /** The sentence for the battle's state, or its result. */
  readonly sentence?: string | undefined
  /** The battle ended; the page reads no more. */
  readonly ended?: boolean
  /** Why the last press gave no choice. */
  readonly said?: string | undefined
  readonly pressed?: Pressed | undefined
  /** The Showdown tab's last answer when the open request came: a later one was to another press. */
  readonly heard?: number | undefined
  /** A pick that stands on Showdown, such as one among its own buttons (#247). */
  readonly own?: StandingPick | undefined
}

const JOINED: LivePage = { joined: true, played: '', battle: NO_BATTLE }

/** The page when it opens: it follows a battle the add-on holds already. */
export const openedPage = (value: BattleValue | undefined): LivePage => ({
  ...JOINED,
  joined: value !== undefined,
})

/** The page after "Join my battle". */
export const joinedPage = (): LivePage => JOINED

/** The battle's result as a sentence, once the log holds it. */
export function endedIn(log: string): string | undefined {
  const winner = /^\|win\|(.*)$/m.exec(log)?.[1]
  if (winner !== undefined) return SAID.won(winner)
  return /^\|tie(?:\||$)/m.test(log) ? SAID.tie : undefined
}

/**
 * The page's press, its words and the answer it heard stay while the request does; a new request
 * starts them anew.
 */
function carried(page: LivePage, next: LivePage, sent: SentValue | undefined): LivePage {
  const same = next.battle.request?.rqid === page.battle.request?.rqid && page.heard !== undefined
  if (same) return { ...next, said: page.said, pressed: page.pressed, heard: page.heard }
  return { ...next, heard: sent?.press ?? 0 }
}

/**
 * The page after the add-on's battle or answer changed, and whether to let the battle go: at its
 * end the page calls `leave`, which deletes every value of the add-on.
 */
export function follow(
  page: LivePage,
  value: BattleValue | undefined,
  sent?: SentValue,
): { page: LivePage; leave: boolean } {
  if (!page.joined || page.ended === true) return { page, leave: false }
  const stay = (sentence: string) => ({
    page: { ...page, sentence, battle: { ...page.battle, request: undefined } },
    leave: false,
  })
  if (value === undefined) return stay(SAID.noBattle)
  if (value.state !== 'playing') return stay(STATE_SAID[value.state])
  const battle = value.messages.reduce(receive, NO_BATTLE)
  if (!goesOn(page.played, battle.log)) return stay(SAID.apart)
  const sentence = endedIn(battle.log)
  const ended = sentence !== undefined
  const own = standingPick(value)
  const next: LivePage = { joined: true, played: battle.log, battle, sentence, ended, own }
  return { page: carried(page, next, sent), leave: ended }
}

/** A button of the page: a move or a team member by its name. */
export interface Offer {
  readonly label: string
  readonly pick: PlayerPick
}

/**
 * The picks of `request`: each move, then each team member, in the request's order. None at Team
 * Preview: the Showdown tab picks the lead, since the add-on sends moves and switches alone.
 */
export function picksOf(request: Protocol.Request | undefined): Offer[] {
  if (request === undefined || request.requestType === 'wait' || request.requestType === 'team') {
    return []
  }
  const members = (kind: PlayerPick['kind']) =>
    request.side.pokemon.map(({ name }, slot) => ({ label: name, pick: { kind, slot } }))
  if (request.requestType === 'switch') return members('switch')
  const moves = request.active[0]?.moves ?? []
  const offers = moves.map(({ name }, slot) => ({ label: name, pick: { kind: 'move', slot } }))
  return [...(offers as Offer[]), ...members('switch')]
}

/** The page after a press: the choice goes to the add-on, or the page says why there is none. */
export function pressed(
  page: LivePage,
  addon: Pick<Addon, 'choose'>,
  pick: PlayerPick,
  at: number,
): LivePage {
  const request = page.battle.request
  if (request === undefined) return page
  const answer = answerTo(request, pick)
  if ('reason' in answer) return { ...page, said: SAID.reasons[answer.reason], pressed: undefined }
  const press = addon.choose(answer.choice)
  return { ...page, said: undefined, pressed: { press, rqid: request.rqid, at } }
}

const isSilent = (pressed: Pressed, sent: SentValue | undefined, now: number): boolean =>
  sent?.press !== pressed.press && now - pressed.at >= ANSWER_WAIT_MS

/**
 * Whether the page takes a press: one per request, and another once the Showdown tab refused the
 * last one or has not answered it for 10 s.
 */
export function mayPress(page: LivePage, sent: SentValue | undefined, now: number): boolean {
  const request = page.battle.request
  if (request === undefined || page.ended === true) return false
  const { pressed } = page
  if (pressed?.rqid !== request.rqid) return true
  const refused = sent?.press === pressed.press && sent.refused !== undefined
  return refused || isSilent(pressed, sent, now)
}

/**
 * The Showdown tab's refusal of a press this page did not make: one of another tab of our page, or
 * one this page made before it was reloaded.
 */
function refusedElsewhere(page: LivePage, sent: SentValue | undefined): string | undefined {
  if (sent?.refused === undefined) return undefined
  const last = Math.max(page.heard ?? 0, page.pressed?.press ?? 0)
  return sent.press > last ? SAID.refusals[sent.refused] : undefined
}

/** What the page says about the last press. */
export function answerOf(
  page: LivePage,
  sent: SentValue | undefined,
  now: number,
): string | undefined {
  const { pressed } = page
  if (pressed !== undefined && sent?.press === pressed.press) {
    return sent.refused === undefined ? undefined : SAID.refusals[sent.refused]
  }
  if (pressed === undefined && page.said !== undefined) return page.said
  const elsewhere = refusedElsewhere(page, sent)
  if (elsewhere !== undefined || pressed === undefined) return elsewhere
  return isSilent(pressed, sent, now) ? SAID.noAnswer : undefined
}

/** The line under the buttons: the answer to the last press, a pick made on Showdown, the wait for
 * the other player, or the lead to pick in the Showdown tab. */
export function answerLine(page: LivePage, sent: SentValue | undefined, now: number): string {
  const answer = answerOf(page, sent, now)
  if (answer !== undefined) return answer
  const kind = page.battle.request?.requestType
  // No lead is picked on this page, so no pick here replaces the one made there.
  const { own } = page
  if (own && ownStands(own.request, page.battle.request?.rqid, page.pressed?.rqid))
    return PICK_LINES[own.place][kind === 'team' ? 'waits' : 'menu']
  if (kind === 'wait') return SAID.reasons.wait
  return kind === 'team' ? SAID.leadInShowdown : ''
}
