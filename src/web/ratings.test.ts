// The players' ratings (#216): the intro's `|player|` lines give them, the panel and the team list
// show each beside its name, and a page without a panel says them in the line for the picked replay.
import { describe, expect, it } from 'vitest'

import replay1256 from '../../test/fixtures/replays/gen4ou-2719079523.json'
import replay994052 from '../../test/fixtures/replays/smogtours-gen3ou-994052.json'
import { readReplay, type Replay } from '../script/replay'
import { flipSides } from './flip'
import { loadedFrom, pickedFrom, type PickView } from './pick-lines'
import { createReplayChoice, type ReplaySummary } from './replay-choice'
import { flippedLine, panelText, pickedLine, ratingsSentence, sideLine } from './status'
import { streamOfLoaded } from './stream'
import { teamLists } from './teams'

const RATED = readReplay(replay1256)
const UNRATED = readReplay(replay994052)

/** `replay` with `edit` run over its log. */
const edited = (replay: Replay, edit: (log: string) => string): Replay => ({
  ...replay,
  log: edit(replay.log),
})

/** The rated replay with `rating` as the rating field of player 2's line. */
const withP2Rating = (rating: string) =>
  edited(RATED, (log) =>
    log.replace(/^(\|player\|p2\|[^|]*\|[^|]*\|)1494$/m, (_, start) => `${String(start)}${rating}`),
  )

async function summaryOf(replay: Replay, near: 'p1' | 'p2' = 'p1'): Promise<ReplaySummary> {
  const choice = createReplayChoice(() => Promise.resolve(replay))
  const summary = await choice.loadReplay(near === 'p1' ? replay.id : `${replay.id}?p2`)
  if (summary === undefined) throw new Error('the pick was dropped')
  return summary
}

const [first, second] = RATED.players

describe('the ratings of a replay stream', () => {
  it('gives each side the rating of its player line', () => {
    expect(streamOfLoaded(RATED).ratings).toEqual({ near: 1256, far: 1494 })
    expect(streamOfLoaded(RATED, 'p2').ratings).toEqual({ near: 1494, far: 1256 })
  })

  it('is absent for a replay without ratings', () => {
    expect(streamOfLoaded(UNRATED).ratings).toBeUndefined()
  })

  it('keeps the first rating when a later player line has another', () => {
    const other = edited(RATED, (log) =>
      log.replace('|teamsize|p1', `|player|p2|${String(second)}|1|1999\n|teamsize|p1`),
    )
    expect(other.log).not.toBe(RATED.log)
    expect(streamOfLoaded(other).ratings?.far).toBe(1494)
  })

  it('keeps the rating when a later player line has none', () => {
    const again = edited(RATED, (log) =>
      log.replace('|turn|1\n', `|player|p2|${String(second)}|\n|turn|1\n`),
    )
    const early = edited(RATED, (log) =>
      log.replace('|teamsize|p1', `|player|p2|${String(second)}|\n|teamsize|p1`),
    )
    expect(again.log).not.toBe(RATED.log)
    expect(early.log).not.toBe(RATED.log)
    expect(streamOfLoaded(again).ratings?.far).toBe(1494)
    expect(streamOfLoaded(early).ratings?.far).toBe(1494)
  })

  it.each(['', '0', '-5', '1e3', '0x10', '1500.5', '<b>9</b>', ' ', '9'.repeat(30)])(
    'shows no rating for the field %j, and still plays the replay',
    (field) => {
      const odd = withP2Rating(field)
      expect(odd.log).not.toBe(RATED.log)
      expect(streamOfLoaded(odd).ratings).toEqual({ near: 1256 })
    },
  )
})

describe('the ratings on the page', () => {
  it('stands beside the name in a side heading, and no rating leaves no brackets', () => {
    expect(sideLine('near', 'Alice', 1289)).toBe('Near side: Alice (1289)')
    expect(sideLine('far', 'Alice')).toBe('Far side: Alice')
  })

  it('follows its player through a flip on the panel', async () => {
    expect(panelText(await summaryOf(RATED), undefined)).toMatchObject({
      near: `Near side: ${String(first)} (1256)`,
      far: `Far side: ${String(second)} (1494)`,
    })
    expect(panelText(await summaryOf(RATED, 'p2'), undefined)).toMatchObject({
      near: `Near side: ${String(second)} (1494)`,
      far: `Far side: ${String(first)} (1256)`,
    })
    expect(panelText(await summaryOf(UNRATED), undefined).near).toBe(
      `Near side: ${String(UNRATED.players[0])}`,
    )
  })

  it('heads the team list as the panel does', async () => {
    const summary = await summaryOf(RATED, 'p2')
    const preview = { near: [], far: [] }
    expect(teamLists({ ...summary, preview })?.map(({ heading }) => heading)).toEqual([
      `Far side: ${String(first)} (1256)`,
      `Near side: ${String(second)} (1494)`,
    ])
  })
})

describe('the sentence of a page without a panel', () => {
  const sentence = `Ratings: ${String(first)} 1256, ${String(second)} 1494.`

  it('names the players in the order of the label, on either side', async () => {
    expect(ratingsSentence(await summaryOf(RATED))).toBe(sentence)
    expect(ratingsSentence(await summaryOf(RATED, 'p2'))).toBe(sentence)
  })

  it('names the one rated player alone, and nothing without ratings', async () => {
    expect(ratingsSentence(await summaryOf(withP2Rating('')))).toBe(
      `Ratings: ${String(first)} 1256.`,
    )
    expect(ratingsSentence(await summaryOf(UNRATED))).toBe('')
  })

  it('stands before "Press Start to play it." in both pick lines', () => {
    expect(pickedLine('L', 'Ratings: A 1.')).toBe('Picked L. Ratings: A 1. Press Start to play it.')
    expect(flippedLine('L', 'A', 'Ratings: A 1.')).toBe(
      "Picked L, seen from A's side. Ratings: A 1. Press Start to play it.",
    )
  })

  /** A page that says the sentence, or one with a panel. */
  function page(says: boolean, shown: ReplaySummary) {
    const lines: string[] = []
    let held = shown
    const view: PickView = {
      testReplay: { selectedIndex: 0 },
      showReplay: (summary) => {
        held = summary
      },
      shownReplay: () => held,
      keepPick: () => undefined,
      restorePick: () => undefined,
      status: (line) => lines.push(line),
      visitorLine: () => undefined,
      ...(says ? { ratingsNote: ratingsSentence } : {}),
    }
    return { view, lines }
  }

  it('is part of the line after a pick and after a Load where the page says it', async () => {
    const summary = await summaryOf(RATED)
    const says = page(true, summary)
    pickedFrom(says.view)(summary)
    loadedFrom(says.view)(summary)
    const line = `Picked ${summary.label}. ${sentence} Press Start to play it.`
    expect(says.lines).toEqual([line, line])
    const panel = page(false, summary)
    pickedFrom(panel.view)(summary)
    expect(panel.lines).toEqual([`Picked ${summary.label}. Press Start to play it.`])
  })

  it('is part of the flipped line where the page says it', async () => {
    const choice = createReplayChoice(() => Promise.resolve(RATED))
    const summary = await choice.loadReplay(RATED.id)
    if (summary === undefined) throw new Error('the pick was dropped')
    const { view } = page(true, summary)
    const line = await flipSides(choice, view, {
      holds: () => false,
      startAgain: () => Promise.resolve(undefined),
    })
    expect(line).toBe(
      `Picked ${summary.label}, seen from ${String(second)}'s side. ${sentence} Press Start to play it.`,
    )
  })
})
