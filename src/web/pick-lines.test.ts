import { describe, expect, it } from 'vitest'

import { FetchError } from './fetch'
import { loadedFrom, pickedFrom, type PickFlow, type PickView, showPick } from './pick-lines'
import { createReplayChoice, type ReplaySummary } from './replay-choice'
import { TEST_REPLAYS } from './replays'
import type { VisitorLine } from './visitor'

/** 994052's replay label: the line names the game by it (#90). */
const PLAYED = 'Gen 3 OU: A Welcome Guest vs xXEricXx (994052)'
/** The viewer with a dump ready and its game playing: its page tells END. */
const VIEWER_GAME: PickFlow = {
  playing: () => ({ replay: PLAYED, tellsEnd: true }),
  dumpReady: () => true,
}
/** A page with a dump ready and no game playing. */
const NO_GAME: PickFlow = { playing: () => undefined, dumpReady: () => true }
const UNREACHABLE =
  'The page could not reach replay.pokemonshowdown.com. Check your connection and try again.'

/** A page that records what the flow shows on its status line, as replay-view.ts writes it. */
function recordingView() {
  const lines: VisitorLine[] = []
  let held: ReplaySummary | undefined
  const view: PickView = {
    testReplay: { selectedIndex: 0 },
    showReplay: (summary) => {
      held = summary
    },
    shownReplay: () => held,
    keepPick: () => undefined,
    restorePick: () => undefined,
    status: (line) => lines.push({ line, detail: '', report: false }),
    visitorLine: (shown) => lines.push(shown),
  }
  return { view, lines, shown: () => lines.at(-1) }
}

/** A choice whose Load of a link gets no answer from Showdown. */
const offline = () =>
  createReplayChoice(() =>
    Promise.reject(new FetchError('no answer', 'https://replay.pokemonshowdown.com/gen3ou-1.json')),
  )

const example = (id: string) => {
  const found = TEST_REPLAYS.find((replay) => replay.id === id)
  if (found === undefined) throw new Error(`no test replay ${id}`)
  return found
}

describe('the line of a failed pick', () => {
  it('says that the game plays on with the replay it plays, on a page that tells END', async () => {
    const { view, shown } = recordingView()
    await showPick(view, offline().loadReplay('gen3ou-1'), VIEWER_GAME, loadedFrom(view))
    expect(shown()).toMatchObject({
      line: `${UNREACHABLE} The game plays on with ${PLAYED}.`,
      report: false,
      replay: 'gen3ou-1',
    })
  })

  // A page that cannot tell END counts a game past its end as playing, so it never says plays on.
  it('says that the emulator holds the replay, on a page that cannot tell END', async () => {
    const { view, shown } = recordingView()
    const game = { playing: () => ({ replay: PLAYED, tellsEnd: false }) }
    await showPick(view, offline().loadReplay('gen3ou-1'), game, loadedFrom(view))
    expect(shown()?.line).toBe(`${UNREACHABLE} The emulator holds ${PLAYED}.`)
  })

  // D12 a: a refused Load before any run, then Start plays the pick the list still shows.
  it('names what Start plays while no game plays: the pick the list shows', async () => {
    const { view, shown } = recordingView()
    const choice = offline()
    await showPick(view, choice.pickTestReplay(example('smogtours-gen3ou-994052')), NO_GAME)
    await showPick(view, choice.loadReplay('gen3ou-1'), NO_GAME, loadedFrom(view))
    expect(shown()?.line).toBe(`${UNREACHABLE} Start plays ${PLAYED}.`)
  })

  // U2 of the batch's review: before a dump, Start asks for it and plays nothing.
  it('names no pick before a dump is ready, as Start would ask for the dump', async () => {
    const { view, shown } = recordingView()
    const choice = offline()
    const noDump = { playing: () => undefined, dumpReady: () => false }
    await showPick(view, choice.pickTestReplay(example('smogtours-gen3ou-994052')), noDump)
    await showPick(view, choice.loadReplay('gen3ou-1'), noDump, loadedFrom(view))
    expect(shown()?.line).toBe(UNREACHABLE)
  })

  it('names no pick on a page that tells no dump', async () => {
    const { view, shown } = recordingView()
    const choice = offline()
    await showPick(view, choice.pickTestReplay(example('smogtours-gen3ou-994052')), {})
    await showPick(view, choice.loadReplay('gen3ou-1'), {}, loadedFrom(view))
    expect(shown()?.line).toBe(UNREACHABLE)
  })

  it('names no game while none plays and the page holds no pick', async () => {
    const { view, shown } = recordingView()
    await showPick(view, offline().loadReplay('gen3ou-1'), NO_GAME, loadedFrom(view))
    expect(shown()?.line).toBe(UNREACHABLE)
  })

  // A game id comes from other people's files, so the line holds 120 characters of it.
  it('cuts a long id of the game that plays to 120 characters', async () => {
    const { view, shown } = recordingView()
    const long = 'x'.repeat(5000)
    const game = { playing: () => ({ replay: long, tellsEnd: true }) }
    await showPick(view, offline().loadReplay('gen3ou-1'), game, loadedFrom(view))
    expect(shown()?.line).toContain(`The game plays on with ${'x'.repeat(119)}….`)
  })

  it('goes with the next pick, which asks for Start and leaves nothing under "Details"', async () => {
    const { view, shown } = recordingView()
    const choice = offline()
    await showPick(view, choice.loadReplay('gen3ou-1'), VIEWER_GAME, loadedFrom(view))
    const next = 'smogtours-gen3ou-994086'
    const picked: Promise<ReplaySummary | undefined> = choice.pickTestReplay(example(next))
    await showPick(view, picked, VIEWER_GAME, pickedFrom(view))
    expect(shown()).toEqual({
      line: 'Picked Gen 3 OU: dataexpunged vs Halbert Simpson (994086). Press Start to play it.',
      detail: '',
      report: false,
    })
  })
})
