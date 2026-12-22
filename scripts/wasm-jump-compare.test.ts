import { describe, expect, it } from 'vitest'

import {
  compareTurn,
  type Moment,
  type Moments,
  outcomeOf,
  type PartyMon,
  pixelsApart,
  songsPlaying,
  type TurnPlan,
} from './wasm-jump-compare.ts'

const PIXELS = 240 * 160
const frameWith = (...at: number[]) => {
  const words = new Uint16Array(PIXELS)
  for (const pixel of at) words[pixel] = 1
  return words
}

const MON: PartyMon = { species: 51, hp: 100, maxHp: 100, status: 0 }
const moment = (frame: number, change: Partial<Moment> = {}): Moment => ({
  frame,
  words: frameWith(),
  parties: { near: [MON, MON], far: [MON] },
  songs: [7],
  ...change,
})

const PLAN: TurnPlan = {
  turn: 4,
  ops: ['turn', 'print', 'move', 'turn'],
  watched: [{ side: 'near', slot: 0, value: 'hp' }],
}
const whole: Moments = [undefined, moment(100), moment(160), moment(400)]
/** The same turn 90 frames later in a run of its own, with some moments changed. */
const jumpWith = (changes: Readonly<Record<number, Partial<Moment>>> = {}): Moments =>
  whole.map((one, at) => one && moment(one.frame + 90, changes[at]))

const verdict = (jump: Moments) => compareTurn(PLAN, whole, jump)

describe('the pixels apart', () => {
  it('count the scene above row 112 and the text box under it', () => {
    const apart = pixelsApart(frameWith(), frameWith(0, 240 * 112 - 1, 240 * 112, PIXELS - 1))
    expect(apart).toEqual({ scene: 2, box: 2 })
  })
})

describe('a jump beside the whole replay', () => {
  it('has no problem where only the arrival differs', () => {
    expect(verdict(jumpWith())).toEqual({ problems: [], notes: [] })
  })

  it('parts by a pixel at the start of the turn or of the next one, and notes one between', () => {
    const words = frameWith(5)
    expect(verdict(jumpWith({ 1: { words } })).problems).toEqual([
      '1/0 pixels apart at op 1, print',
    ])
    expect(verdict(jumpWith({ 3: { words } })).problems).toEqual(['1/0 pixels apart at op 3, turn'])
    expect(verdict(jumpWith({ 2: { words } }))).toEqual({
      problems: [],
      notes: ['1/0 pixels apart at op 2, move'],
    })
  })

  it('parts by an op that takes more than 3 frames longer or less, and notes fewer', () => {
    expect(verdict(jumpWith({ 3: { frame: 493 } })).notes).toEqual(['move takes 3 frames more'])
    expect(verdict(jumpWith({ 3: { frame: 486 } })).problems).toEqual(['move takes 4 frames less'])
  })

  it('parts by a watched value of a Pokémon and notes any other', () => {
    const parties = {
      near: [
        { ...MON, hp: 9 },
        { ...MON, hp: 8 },
      ],
      far: [MON],
    }
    expect(verdict(jumpWith({ 1: { parties } }))).toEqual({
      problems: ['near 0 hp 100>9'],
      notes: ['near 1 hp 100>8'],
    })
  })

  it('parts by a sound that plays in one run alone, as the low-HP beep', () => {
    expect(verdict(jumpWith({ 1: { songs: [7, 9] } })).problems).toEqual(['sounds 7>7 9'])
    expect(verdict(jumpWith({ 1: { songs: [] } })).problems).toEqual(['sounds 7>none'])
  })

  it('parts where a run did not reach an op', () => {
    expect(verdict(jumpWith().slice(0, 3)).problems).toEqual(['turn is op 3 of one run alone'])
    expect(verdict([]).problems).toEqual(['the turn did not start in both runs'])
  })
})

describe('the outcome of a turn', () => {
  const [good, bad] = [
    { problems: [], notes: ['x'] },
    { problems: ['x'], notes: [] },
  ]
  const known = { ...PLAN, known: 'the doll' }

  it('fails on a problem that is not known, and on a known one that has gone', () => {
    expect(outcomeOf(PLAN, good)).toEqual({ word: 'equal', fails: false })
    expect(outcomeOf(PLAN, bad)).toEqual({ word: 'PARTS', fails: true })
    expect(outcomeOf(known, bad)).toEqual({ word: 'parts as known (the doll)', fails: false })
    expect(outcomeOf(known, good).fails).toBe(true)
  })
})

describe('the songs that play', () => {
  it('are the headers of the players that run and do not pause', () => {
    const memory = new Uint8Array(0x03008000)
    const view = new DataView(memory.buffer)
    const put = (at: number, value: number) => {
      view.setUint32(at, value, true)
    }
    put(0x03007ff0, 0x1000)
    put(0x1000 + 0x24, 0x2000)
    const player = (at: number, header: number, status: number, next: number) => {
      put(at, header)
      put(at + 4, status)
      put(at + 0x3c, next)
    }
    player(0x2000, 0x111, 0x3, 0x2100)
    player(0x2100, 0x222, 0x80000001, 0x2200)
    player(0x2200, 0x333, 0, 0x2300)
    player(0x2300, 0x444, 0x1, 0)
    expect(songsPlaying(memory)).toEqual([0x111, 0x444])
  })

  it('are none before the sound engine runs', () => {
    expect(songsPlaying(new Uint8Array(16))).toEqual([])
  })
})
