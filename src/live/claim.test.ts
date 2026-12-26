import { describe, expect, it } from 'vitest'

import { closedBy, holderOf, mayAnswerLeft, mayRejoin, mayWrite, pressFor } from './claim'
import type { Claim } from './claim'
import { NO_RELAY, RELAY_VERSION } from './relay'
import type { Relay, RelayState } from './relay'

const ROOM = 'battle-gen5ou-1000000001'
const OTHER = 'battle-gen5ou-1000000002'
const NOW = 1_800_000_000_000
/** The time of the press of "Join my battle". */
const PRESS = NOW - 60_000

/** A tab that follows `room`, with its claim. */
const tab = (
  room: string | undefined,
  claim: Claim,
  fields: Partial<Relay> = {},
): { relay: Relay; claim: Claim } => ({
  relay: { ...NO_RELAY, room, joins: 1, mine: true, ...fields },
  claim,
})

const stored = (
  room: string | undefined,
  state: RelayState,
  claim?: Claim,
  messages = ['|init|battle'],
): object => ({
  version: RELAY_VERSION,
  ...(room === undefined ? {} : { room }),
  messages,
  state,
  ...(claim && { claim }),
})

const may = (value: unknown, { relay, claim }: ReturnType<typeof tab>): boolean =>
  mayWrite(value, relay, claim)

const first: Claim = { tab: 'first', joined: NOW, press: PRESS }
const later: Claim = { tab: 'later', joined: NOW + 1_000, press: PRESS }

describe('the claim on the battle', () => {
  it('lets the tab with the battle’s last join write', () => {
    expect(may(undefined, tab(ROOM, first))).toBe(true)
    expect(may(stored(ROOM, 'playing', first), tab(ROOM, first))).toBe(true)
    expect(may(stored(ROOM, 'playing', first), tab(ROOM, later))).toBe(true)
    expect(may(stored(ROOM, 'playing', later), tab(ROOM, first))).toBe(false)
    expect(may(stored(ROOM, 'playing'), tab(ROOM, first))).toBe(true)
    const odd = { tab: 7 } as unknown as Claim
    expect(may(stored(ROOM, 'playing', odd), tab(ROOM, first))).toBe(true)
  })

  it('lets one of two tabs write when both joined at once', () => {
    const twin = { ...first, tab: 'twin' }
    expect(may(stored(ROOM, 'playing', first), tab(ROOM, twin))).toBe(true)
    expect(may(stored(ROOM, 'playing', twin), tab(ROOM, first))).toBe(false)
  })

  it('keeps a tab of another battle out while the stored one holds the press', () => {
    expect(may(stored(OTHER, 'playing', first), tab(ROOM, later))).toBe(false)
    expect(may(stored(OTHER, 'reload', first, []), tab(ROOM, later))).toBe(false)
    expect(may(stored(OTHER, 'playing', first), tab(undefined, later))).toBe(false)
    expect(may(stored(OTHER, 'closed', first), tab(ROOM, later))).toBe(false)
    expect(may(stored(OTHER, 'gone', first), tab(ROOM, later))).toBe(false)
    expect(may(stored(OTHER, 'gone', first, []), tab(ROOM, later))).toBe(true)
    expect(may(stored(OTHER, 'closed', first, []), tab(ROOM, later))).toBe(true)
    expect(may(stored(undefined, 'unknown-client', later, []), tab(ROOM, first))).toBe(true)
    expect(may({ ...stored(OTHER, 'playing', later), version: 2 }, tab(ROOM, first))).toBe(true)
  })

  it('counts a press for one battle: the next press lets another out', () => {
    const next = { ...later, press: PRESS + 1 }
    expect(may(stored(OTHER, 'closed', first), tab(ROOM, next))).toBe(true)
    expect(may(stored(OTHER, 'playing', first), tab(ROOM, next))).toBe(true)
    expect(may(stored(ROOM, 'playing', next), tab(ROOM, later))).toBe(false)
    expect(may(stored(OTHER, 'playing', next), tab(ROOM, later))).toBe(false)
  })

  it('lets a tab whose battle is over write that battle alone', () => {
    for (const over of [{ ended: true }, { state: 'gone' }, { state: 'closed' }] as const) {
      const ended = tab(ROOM, later, over)
      expect(may(undefined, ended), JSON.stringify(over)).toBe(false)
      expect(may(stored(OTHER, 'gone', first, []), ended), JSON.stringify(over)).toBe(false)
      expect(may(stored(ROOM, 'playing', first), ended), JSON.stringify(over)).toBe(true)
    }
    expect(may(undefined, tab(undefined, first, { state: 'unknown-client' }))).toBe(true)
  })

  // Scene: two Showdown tabs of the player hear the battle; the one that held it closes or leaves
  // the room, and the other plays on.
  it('lets a tab of the battle take over from a tab of it that closed or went', () => {
    for (const state of ['closed', 'gone', 'unknown-client'] as const) {
      expect(may(stored(ROOM, state, later), tab(ROOM, first)), state).toBe(true)
      expect(may(stored(ROOM, state, later), tab(ROOM, first, { ended: true })), state).toBe(false)
      expect(may(stored(OTHER, state, later), tab(ROOM, first)), state).toBe(false)
    }
    expect(may(stored(ROOM, 'reload', later), tab(ROOM, first))).toBe(false)
  })

  // Scene: a tab must leave its battle and join it again. A press that took another battle lets
  // nothing out; a reload of the battle the press took asks again, though its claim is not yet the
  // latest.
  it('lets a tab join again under a press that took no other battle', () => {
    const { relay } = tab(ROOM, { ...first, joined: 0 }, { state: 'reload', rejoin: 'due' })
    expect(mayRejoin(undefined, relay, PRESS)).toBe(true)
    expect(mayRejoin(stored(ROOM, 'playing', later), relay, PRESS)).toBe(true)
    expect(mayRejoin(stored(OTHER, 'playing', first), relay, PRESS)).toBe(false)
    expect(mayRejoin(stored(OTHER, 'gone', first, []), relay, PRESS)).toBe(true)
    expect(mayRejoin(stored(OTHER, 'playing', first), relay, PRESS + 1)).toBe(true)
    expect(mayRejoin(stored(ROOM, 'playing', later), relay, PRESS - 1)).toBe(false)
  })

  // Scene: a battle runs past the two hours for which a press waits for one.
  it('holds a press past two hours for the battle it took alone', () => {
    const HOURS = 60 * 60 * 1000
    const at = (after: number, value?: unknown, room?: string) =>
      pressFor({ version: RELAY_VERSION, at: PRESS }, value, room, PRESS + after)
    const taken = stored(ROOM, 'playing', first)
    expect(at(HOURS)).toBe(PRESS)
    expect(at(2 * HOURS)).toBeUndefined()
    expect(at(3 * HOURS, taken, ROOM)).toBe(PRESS)
    expect(at(3 * HOURS, stored(ROOM, 'closed', first), ROOM)).toBe(PRESS)
    expect(at(3 * HOURS, taken, OTHER)).toBeUndefined()
    expect(at(3 * HOURS, taken)).toBeUndefined()
    expect(at(3 * HOURS, stored(ROOM, 'playing'), ROOM)).toBeUndefined()
    expect(at(3 * HOURS, stored(ROOM, 'playing', { ...first, press: 1 }), ROOM)).toBeUndefined()
    expect(at(-1, taken, ROOM)).toBeUndefined()
    const none = stored(undefined, 'unknown-client', first, [])
    expect(at(3 * HOURS, none)).toBeUndefined()
    expect(pressFor({ version: 2, at: PRESS }, taken, ROOM, PRESS)).toBeUndefined()
  })

  // Scene: a tab of the battle finds out whom it waits for, and what that tab's lock tells once free.
  it('names the tab to wait for by its lock, and closes the battle of one that is gone', () => {
    const { relay } = tab(ROOM, first)
    const locked = { ...later, locked: true } as const
    const held = stored(ROOM, 'playing', locked)
    expect(holderOf(held, relay)).toBe('later')
    expect(holderOf(stored(ROOM, 'closed', locked), relay)).toBeUndefined()
    expect(holderOf(stored(OTHER, 'playing', locked), relay)).toBeUndefined()
    expect(holderOf(stored(ROOM, 'playing', later), relay)).toBeUndefined()
    expect(holderOf(stored(ROOM, 'playing'), relay)).toBeUndefined()
    expect(holderOf(undefined, relay)).toBeUndefined()
    expect(closedBy(held, 'later')).toEqual({ ...held, state: 'closed' })
    expect(closedBy(held, 'first')).toBeUndefined()
    expect(closedBy(undefined, 'later')).toBeUndefined()
    expect(may(closedBy(held, 'later'), tab(ROOM, first))).toBe(true)
  })

  // Scene: a tab left battle A, and the store holds battle B, which its tab closed.
  it('keeps a tab that left one battle silent about another', () => {
    const closed = stored(OTHER, 'closed', later)
    expect(mayAnswerLeft(closed, ROOM, 'first', PRESS)).toBe(false)
    expect(mayAnswerLeft(stored(ROOM, 'closed', later), ROOM, 'first', PRESS)).toBe(true)
  })
})

// Scene: the player makes the battle private in the middle of it, which gives its room another ID.
describe('the claim on a battle whose room got another ID (#260)', () => {
  const HIDDEN = `${ROOM}-abc123pw`
  const value = stored(ROOM, 'playing', first)

  it('stays with the tab and its press, also past two hours', () => {
    expect(may(value, tab(HIDDEN, first))).toBe(true)
    expect(may(value, tab(HIDDEN, { ...first, tab: 'other', joined: NOW - 1 }))).toBe(false)
    const wanted = { version: RELAY_VERSION, at: PRESS }
    expect(pressFor(wanted, value, HIDDEN, NOW + 3 * 60 * 60 * 1000)).toBe(PRESS)
  })

  it('waits for the holder, answers and joins again as before', () => {
    const locked = stored(ROOM, 'playing', { ...first, locked: true })
    expect(holderOf(locked, tab(HIDDEN, later).relay)).toBe('first')
    expect(mayAnswerLeft(value, HIDDEN, 'first', PRESS)).toBe(true)
    expect(mayRejoin(value, tab(HIDDEN, later).relay, PRESS)).toBe(true)
    expect(mayRejoin(value, tab(OTHER, later).relay, PRESS)).toBe(false)
  })
})
