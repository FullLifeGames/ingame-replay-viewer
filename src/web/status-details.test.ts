import { describe, expect, it } from 'vitest'

import {
  countsShown,
  endedLine,
  replayDetail,
  replaySummaryLine,
  runningLine,
  progressHidden,
} from './status'

/** 994052's replay label (label.ts), which every status line names it by (#90). */
const LABEL = 'Gen 3 OU: A Welcome Guest vs xXEricXx (994052)'
const SUMMARY = { label: LABEL, instructions: 461, streamBytes: 8346 }

// #90: the summary above "Not shown" names the replay as the select does; its counts are a
// developer's numbers, so they wait under the page's one "Details".
describe('the summary of the picked replay', () => {
  it('names the replay by its label alone', () => {
    expect(replaySummaryLine(SUMMARY)).toBe(LABEL)
  })

  it('counts its instructions and bytes under "Details"', () => {
    expect(replayDetail(SUMMARY)).toBe('461 instructions, 8346 bytes of instruction stream.')
  })
})

// #129: on the viewer, "Details" holds the running replay's counts beside its progress line, so a
// pick during a run or after its END leaves them until the next Start.
describe('the counts under "Details"', () => {
  const RUNNING = { instructions: 461, streamBytes: 8346 }
  const PICKED = { instructions: 512, streamBytes: 9120 }
  const RUNNING_COUNTS = '461 instructions, 8346 bytes of instruction stream.'
  const PICKED_COUNTS = '512 instructions, 9120 bytes of instruction stream.'

  it("gives the pick's counts before the first run", () => {
    expect(countsShown(PICKED, undefined)).toBe(PICKED_COUNTS)
  })

  it("keeps the running replay's counts after a pick during the run", () => {
    expect(countsShown(PICKED, { summary: RUNNING })).toBe(RUNNING_COUNTS)
  })

  it("keeps the ended replay's counts after a pick at its END", () => {
    // The run stays the page's current one after END, as its progress line stays.
    const ended = { summary: RUNNING, finishedMs: 61_000 }
    expect(countsShown(PICKED, ended)).toBe(RUNNING_COUNTS)
  })

  it("gives the new run's counts once the next Start plays the pick", () => {
    expect(countsShown(PICKED, { summary: PICKED })).toBe(PICKED_COUNTS)
  })

  it("gives the pick's counts for a run of the test hook, which has no summary", () => {
    expect(countsShown(PICKED, { summary: undefined })).toBe(PICKED_COUNTS)
  })

  it('gives none while nothing is picked and no run has counts', () => {
    expect(countsShown(undefined, { summary: undefined })).toBe('')
  })
})

// #200: after a stop, the old run's counts and progress describe nothing a new pick plays.
describe('the counts after a stop', () => {
  const RUNNING = { instructions: 461, streamBytes: 8346 }
  const PICKED = { instructions: 512, streamBytes: 9120 }
  const stopped = { summary: RUNNING, failure: 'The game stopped' }

  it("gives the new pick's counts", () => {
    expect(countsShown(PICKED, stopped)).toBe('512 instructions, 9120 bytes of instruction stream.')
  })

  it("keeps the stopped run's counts while its own replay is shown", () => {
    expect(countsShown(RUNNING, stopped)).toBe(
      '461 instructions, 8346 bytes of instruction stream.',
    )
  })

  it("keeps the pick's counts for a stopped run of the test hook", () => {
    expect(countsShown(PICKED, { summary: undefined, failure: 'x' })).toBe(
      '512 instructions, 9120 bytes of instruction stream.',
    )
  })

  it("still keeps the run's counts after a pick during a run that did not stop", () => {
    expect(countsShown(PICKED, { summary: RUNNING, failure: undefined })).toBe(
      '461 instructions, 8346 bytes of instruction stream.',
    )
  })

  it('empties the progress line for a stopped run while another pick shows', () => {
    expect(progressHidden(stopped, PICKED)).toBe(true)
    expect(progressHidden(stopped, RUNNING)).toBe(false)
    expect(progressHidden(stopped, undefined)).toBe(false)
    expect(progressHidden({ summary: RUNNING, failure: undefined }, PICKED)).toBe(false)
  })
})

// #90: a run without sound says why in our words; the browser's own words wait under "Details".
describe('the lines of a run without sound', () => {
  const refused = { reason: 'the audio did not resume', words: 'refused for the test' }
  const wordless = { reason: 'the audio did not resume', words: '' }

  it('puts the browser\'s words under "Details" of the running line', () => {
    expect(runningLine({ label: LABEL }, { silence: refused })).toEqual({
      line: `Running ${LABEL}. It plays without sound: the audio did not resume.`,
      detail: 'refused for the test',
    })
  })

  it('puts the browser\'s words under "Details" of the END line', () => {
    expect(endedLine(LABEL, refused)).toEqual({
      line: `Played ${LABEL} to the end of the battle. It played without sound: the audio did not resume.`,
      detail: 'refused for the test',
    })
  })

  it("gives the line alone for a silence without the browser's words", () => {
    expect(runningLine({ label: LABEL }, { silence: wordless })).toEqual({
      line: `Running ${LABEL}. It plays without sound: the audio did not resume.`,
      detail: '',
    })
    expect(endedLine(LABEL, wordless)).toEqual({
      line: `Played ${LABEL} to the end of the battle. It played without sound: the audio did not resume.`,
      detail: '',
    })
  })

  it('gives the line alone for a run with sound', () => {
    expect(runningLine({ label: LABEL }, { silence: undefined })).toEqual({
      line: `Running ${LABEL}.`,
      detail: '',
    })
    expect(endedLine(LABEL)).toEqual({
      line: `Played ${LABEL} to the end of the battle.`,
      detail: '',
    })
  })
})
