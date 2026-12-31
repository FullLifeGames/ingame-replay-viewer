import { describe, expect, it } from 'vitest'

import {
  figureLine,
  figuresOf,
  pickVerdict,
  PICKED_RUN,
  RELOAD_RUN,
  soundVerdict,
  type SoundSample,
  tabLines,
  wantedChecks,
} from './live-emerald-room-checks.ts'

const MADE = { kind: 'move', name: 'Grassy Glide' } as const

// Scene: the run reads each pick of the game in the server's log (#248).
describe('a pick against the server’s log', () => {
  it('is found when the log shows it as made', () => {
    expect(pickVerdict(MADE, MADE).verdict).toBe('found')
  })

  it('fails the run when the log lacks it or shows another', () => {
    expect(pickVerdict(MADE, undefined)).toEqual({
      verdict: 'fault',
      saw: 'the server’s log lacks the pick move Grassy Glide',
    })
    expect(pickVerdict(MADE, { kind: 'move', name: 'U-turn' })).toEqual({
      verdict: 'fault',
      saw: 'the pick was move Grassy Glide, the server’s log shows move U-turn',
    })
  })

  it('is left open where no line can show it, as for a Pokémon that fainted first', () => {
    const shown = { kind: 'none', why: 'fainted before its move' } as const
    expect(pickVerdict(MADE, shown).verdict).toBe('unseen')
  })
})

describe('the lines of the frame', () => {
  it('may name no tab, nor what only a tab of our page has', () => {
    const bad = [
      'Pick again in your Showdown tab.',
      'Close other tabs.',
      'Press Join my battle.',
      'Reload the page.',
      'Report it with the link below.',
    ]
    expect(tabLines([...bad, 'Emerald plays your battle.', 'A table', 'stable'])).toEqual(bad)
  })
})

const audio = (written: number, more: object = {}) => ({
  written,
  read: written,
  underruns: 0,
  skipped: 0,
  overruns: 0,
  rms: 0.1,
  rate: 48_000,
  state: 'running',
  ...more,
})

/** Ten seconds at 58 frames a second, with the sound at the mixer's own rate. */
const sample = (second: number, more: object = {}): SoundSample => ({
  ms: second * 1000,
  frame: 100 + second * 58,
  audio: audio(second * 84_096, more),
})

describe('the figures of a time of listening', () => {
  it('count between the first look and the last', () => {
    const looks = [sample(0, { rms: 0 }), sample(5, { rms: 0.2 }), sample(10, { underruns: 3 })]
    expect(figuresOf(looks)).toEqual({
      seconds: 10,
      fps: 58,
      written: 840_960,
      read: 840_960,
      underruns: 3,
      skipped: 0,
      overruns: 0,
      writtenRate: 1,
      rms: 0.2,
      rate: 48_000,
      state: 'running',
      silence: undefined,
    })
  })

  it('count across the wrap of the sample counters', () => {
    const at = (ms: number, written: number) => ({ ms, frame: 0, audio: audio(written) })
    expect(figuresOf([at(0, 2 ** 32 - 10), at(1000, 20)]).written).toBe(30)
  })

  it('stand in one line with the way’s name', () => {
    expect(figureLine('own thread', figuresOf([sample(0), sample(10)]))).toBe(
      'own thread: 58.0 frames a second over 10 s; written 840960 (1.000 of the mixer’s rate), ' +
        'read 840960, dry spells 0, skipped 0, overruns 0, RMS 0.1000, 48000 Hz, running',
    )
  })
})

describe('the verdict on the sound', () => {
  const of = (more: object, last = 840_960) =>
    soundVerdict(figuresOf([sample(0, more), { ...sample(10, more), audio: audio(last, more) }]))

  it('passes a sound at the mixer’s rate, dry spells and all', () => {
    expect(of({ underruns: 0 })).toEqual({ faults: [] })
  })

  it('fails on silence, an overrun and a written rate off 1x, where the context runs', () => {
    expect(of({ rms: 0 })).toEqual({ faults: ['the samples are silent'] })
    expect(of({}, 420_480)).toEqual({
      faults: ['the game wrote its sound at 0.500 of the mixer’s rate'],
    })
    const over = [sample(0), sample(10, { overruns: 2 })]
    expect(soundVerdict(figuresOf(over))).toEqual({ faults: ['the ring overran 2 samples'] })
  })

  it('gives none without a sound output, even on silence', () => {
    expect(of({ rms: 0, state: 'suspended' })).toEqual({
      open: 'the audio context is suspended, so this machine gave the browser no sound output',
    })
    expect(of({ rms: 0, state: undefined, silence: { reason: 'too late' } })).toEqual({
      open: 'the run has no sound: too late',
    })
  })
})

describe('the checks a run wants', () => {
  it('asks for a secure frame over https alone', () => {
    expect(wantedChecks(true)).toContain('secure')
    expect(wantedChecks(false)).not.toContain('secure')
    expect(wantedChecks(false)).not.toContain('tera')
    expect(wantedChecks(false, true)).toEqual(expect.arrayContaining(['aimed', 'tera']))
  })

  it('asks for a gimmick where the format has one, and for Tera where it does (#252)', () => {
    const mega = { tera: false, gimmicks: ['mega'] }
    expect(wantedChecks(false, true, mega)).toContain('gimmick')
    expect(wantedChecks(false, true, mega)).not.toContain('tera')
    expect(wantedChecks(false, true)).not.toContain('gimmick')
  })

  // Scene: National Dex Doubles allows Tera, but the run's leads hold a Z-Crystal and a Mega Stone,
  // and its one aimed turn takes their gimmicks first (#252).
  it('asks for no Tera where the teams hold a Mega Stone or a Z-Crystal', () => {
    const wanted = wantedChecks(false, true, { tera: true, gimmicks: ['mega', 'zmove'] })
    expect(wanted).toContain('gimmick')
    expect(wanted).not.toContain('tera')
  })
})

describe('the checks of a run with a reload (#260)', () => {
  it('stand in no other run', () => {
    const others = wantedChecks(true, true, { tera: true, gimmicks: [] })
    expect(RELOAD_RUN.filter((name) => name.startsWith('reload'))).toHaveLength(8)
    expect(others.filter((name) => name.startsWith('reload'))).toEqual([])
  })
})

describe('the checks of a run with a pick before the reload (#270)', () => {
  it('judge the line on the way and at the menu, and the turn as picked', () => {
    expect(PICKED_RUN.filter((name) => name.startsWith('picked'))).toEqual([
      'pickedWay',
      'pickedMenu',
      'pickedPlayed',
    ])
    expect(PICKED_RUN).not.toContain('reloadPick')
    expect(PICKED_RUN).not.toContain('reloadWords')
    expect(RELOAD_RUN.filter((name) => name.startsWith('picked'))).toEqual([])
    expect(wantedChecks(true).filter((name) => name.startsWith('picked'))).toEqual([])
  })
})

// Scene: the run that reloads Showdown's tab looks at the larger picture at its first menu (#268).
describe('the checks of the larger frame', () => {
  it('stand in the runs with a reload, and in no other', () => {
    for (const run of [RELOAD_RUN, PICKED_RUN]) {
      expect(run).toEqual(expect.arrayContaining(['larger', 'smaller']))
    }
    expect(wantedChecks(true)).not.toContain('larger')
  })
})
