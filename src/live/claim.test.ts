import { describe, expect, it } from 'vitest'

import { mayWrite } from './claim'
import type { Claim } from './claim'
import { NO_RELAY, RELAY_VERSION } from './relay'
import type { Relay, RelayState } from './relay'

const ROOM = 'battle-gen5ou-1000000001'
const OTHER = 'battle-gen5ou-1000000002'
const NOW = 1_800_000_000_000

/** A tab that follows `room`, with its claim. */
const tab = (room: string | undefined, claim: Claim): { relay: Relay; claim: Claim } => ({
  relay: { ...NO_RELAY, room, joins: 1 },
  claim,
})

const stored = (room: string | undefined, state: RelayState, claim?: Claim): object => ({
  version: RELAY_VERSION,
  ...(room === undefined ? {} : { room }),
  messages: [],
  state,
  ...(claim && { claim }),
})

const may = (value: unknown, { relay, claim }: ReturnType<typeof tab>): boolean =>
  mayWrite(value, relay, claim)

describe('the claim on the battle', () => {
  const first = { tab: 'first', joined: NOW }
  const later = { tab: 'later', joined: NOW + 1_000 }

  it('lets the tab with the battle’s last join write', () => {
    expect(may(undefined, tab(ROOM, first))).toBe(true)
    expect(may(stored(ROOM, 'playing', first), tab(ROOM, first))).toBe(true)
    expect(may(stored(ROOM, 'playing', first), tab(ROOM, later))).toBe(true)
    expect(may(stored(ROOM, 'playing', later), tab(ROOM, first))).toBe(false)
    expect(may(stored(ROOM, 'closed', later), tab(ROOM, first))).toBe(false)
    expect(may(stored(ROOM, 'playing'), tab(ROOM, first))).toBe(true)
    expect(may(stored(ROOM, 'playing', { tab: 7 } as unknown as Claim), tab(ROOM, first))).toBe(
      true,
    )
  })

  it('lets one of two tabs write when both joined at once', () => {
    const twin = { tab: 'twin', joined: NOW }
    expect(may(stored(ROOM, 'playing', first), tab(ROOM, twin))).toBe(true)
    expect(may(stored(ROOM, 'playing', twin), tab(ROOM, first))).toBe(false)
  })

  it('keeps a tab of another battle out while the stored one plays', () => {
    expect(may(stored(OTHER, 'playing', first), tab(ROOM, later))).toBe(false)
    expect(may(stored(OTHER, 'reload', first), tab(ROOM, later))).toBe(false)
    expect(may(stored(OTHER, 'playing', first), tab(undefined, later))).toBe(false)
    expect(may(stored(OTHER, 'gone', first), tab(ROOM, first))).toBe(true)
    expect(may(stored(OTHER, 'closed', first), tab(ROOM, first))).toBe(true)
    expect(may(stored(undefined, 'unknown-client', later), tab(ROOM, first))).toBe(true)
    expect(may({ ...stored(OTHER, 'playing', later), version: 2 }, tab(ROOM, first))).toBe(true)
  })

  it('lets a tab whose battle ended write that battle alone', () => {
    const ended = { ...tab(ROOM, later), relay: { ...tab(ROOM, later).relay, ended: true } }
    expect(may(undefined, ended)).toBe(false)
    expect(may(stored(OTHER, 'gone', first), ended)).toBe(false)
    expect(may(stored(ROOM, 'playing', first), ended)).toBe(true)
  })
})
