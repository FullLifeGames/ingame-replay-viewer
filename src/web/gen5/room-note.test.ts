import { describe, expect, it } from 'vitest'

import { isOver, type Look, NO_PORT, NO_START, NO_WEBGL, roomNote, START_SOUND } from './room-note'

/** A look at a game that runs with its sound. */
const look = (more: Partial<Look> = {}): Look => ({
  alone: false,
  started: true,
  failed: undefined,
  stopped: undefined,
  audio: 'running',
  frame: 100,
  ...more,
})

describe("the sentence in the game's place", () => {
  it('is none while the game loads or plays', () => {
    const loading = look({ started: false, audio: undefined, frame: 0 })
    expect(roomNote(loading, undefined)).toBeUndefined()
    expect(roomNote(loading, loading)).toBeUndefined()
    expect(roomNote(look({ frame: 130 }), look())).toBeUndefined()
  })

  // Scene: the press fell in Showdown's page, so the browser holds the frame's sound, and the core
  // waits for it at its first frame.
  it('asks for a click while the held sound keeps the game still', () => {
    const held = look({ audio: 'suspended', frame: 1 })
    expect(roomNote(held, held)).toEqual({ kind: 'sound', text: START_SOUND })
  })

  // Scene: a browser opens its sound device a moment after the game's start.
  it('waits for a second look before it asks', () => {
    const held = look({ audio: 'suspended', frame: 1 })
    expect(roomNote(held, undefined)).toBeUndefined()
    expect(roomNote(held, look({ started: false, frame: 1 }))).toBeUndefined()
  })

  // Scene: a run without the speed cap on a machine without a sound device plays on.
  it('asks for nothing while the frames go on', () => {
    const held = look({ audio: 'suspended', frame: 130 })
    expect(roomNote(held, look({ audio: 'suspended' }))).toBeUndefined()
  })

  it('asks for nothing of a game that stands still with its sound on', () => {
    expect(roomNote(look(), look())).toBeUndefined()
  })

  // Scene: an add-on that hands no port, so the page would wait for ever.
  it('says what to do when the add-on stays away, until it comes after all', () => {
    const waiting = { started: false, audio: undefined, frame: 0 }
    expect(roomNote(look({ ...waiting, alone: true }), undefined)).toEqual({
      kind: 'failed',
      text: NO_PORT,
    })
    expect(roomNote(look(waiting), look({ ...waiting, alone: true }))).toBeUndefined()
  })

  it('names WebGL where the browser has none, and says how to go on after any other failure', () => {
    const failed = { started: false, audio: undefined, frame: 0 }
    expect(roomNote(look({ ...failed, failed: 'webgl' }), undefined)).toEqual({
      kind: 'failed',
      text: NO_WEBGL,
    })
    expect(roomNote(look({ ...failed, failed: 'other' }), undefined)).toEqual({
      kind: 'failed',
      text: NO_START,
    })
  })

  // Scene: the page refuses the battle, or stops following it; the pause leaves the frames still.
  it("gives the stop's own sentence, before any other", () => {
    const stopped = look({ stopped: 'Black 2 stopped.', audio: 'suspended', failed: 'other' })
    expect(roomNote(stopped, stopped)).toEqual({ kind: 'stopped', text: 'Black 2 stopped.' })
  })
})

// Scene: the add-on says the battle ended while the game still plays its last turns.
describe('the game’s end, for "Close the game"', () => {
  it('is there once the game played the battle out', () => {
    expect(isOver('ended', undefined)).toBe(true)
  })

  it('is there once the game stopped or never started', () => {
    expect(isOver('stopped', undefined)).toBe(true)
    expect(isOver(undefined, 'webgl')).toBe(true)
    expect(isOver('waiting', 'other')).toBe(true)
  })

  it('is not there while the game loads, waits or plays', () => {
    for (const phase of [undefined, 'loading', 'waiting', 'entry', 'menu', 'playing'] as const) {
      expect(isOver(phase, undefined), String(phase)).toBe(false)
    }
  })
})
