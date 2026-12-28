import { describe, expect, it } from 'vitest'

import { fitCharset } from '../../gen3/text/charset'
import { FirstUnknownError } from '../../live/first-unknown'
import { GameTypeRefusal } from '../../script/errors'
import { environmentProblem } from '../environment'
import * as shared from '../practice/live-said'
import { BUILDING_LINE } from '../status'
import { battleLine, environmentLine, VISITOR_LINES } from '../visitor'
import { buildFailure, instantiateFailure, RunFailure } from '../wasm/failures'
import { emeraldRoomWords } from './emerald-room-words'
import { EmeraldRefusalError, type EmeraldRefusal } from './emerald-start'
import * as said from './emerald-words'
import { NO_PORT } from './room-note'

const REFUSED: { readonly [K in EmeraldRefusal['kind']]: EmeraldRefusal & { kind: K } } = {
  gen: { kind: 'gen', gen: 5 },
  preview: { kind: 'preview' },
}

const ANSWERS = [...Object.keys(shared.SAID.refusals), 'lost', 'something new']

type Speakers = {
  [K in keyof typeof said as (typeof said)[K] extends (...args: never) => string ? K : never]: true
}

/** What each function of emerald-words.ts says. A new one fails the types until it stands here. */
const SPOKEN: { readonly [K in keyof Speakers]: readonly string[] } = {
  errorLine: [
    ...Object.values(REFUSED).map((why) => said.errorLine(new EmeraldRefusalError(why), false)),
    said.errorLine(new GameTypeRefusal(3, 'multi'), false),
    said.errorLine(new Error('the log changed'), false),
    said.errorLine(new Error('the log changed'), true),
  ],
  rechargeLine: [said.rechargeLine('Mew')],
  moreMovesLine: [said.moreMovesLine('Mew', 4, 24)],
  askLine: [
    said.askLine('Mew', { forced: false }),
    said.askLine('Mew', { first: 'Muk', forced: true }),
  ],
  addonLine: ANSWERS.map(said.addonLine),
}

/** Every text among a module's exports, and in the records among them. */
const texts = (from: object): string[] =>
  Object.values(from).flatMap((value: unknown) => {
    if (typeof value === 'string') return [value]
    return typeof value === 'object' && value !== null ? texts(value) : []
  })

const NO_MEMORY = new RangeError('Out of memory')
const PLACE = { host: 'play.example', pathname: '/live/emerald/' }
const HERE = { isSecureContext: true, crossOriginIsolated: true, moduleWorkers: true }
const problems = [
  { ...HERE, isSecureContext: false },
  { ...HERE, crossOriginIsolated: false },
  { ...HERE, moduleWorkers: false },
  { ...HERE, way: 'no-suspension' as const },
].map((page) => environmentProblem(page, 'the game'))

const visitors = [
  ...Object.values(VISITOR_LINES).map(({ text }) => text),
  ...[
    buildFailure(NO_MEMORY),
    new RunFailure(instantiateFailure(NO_MEMORY)),
    new RunFailure({ kind: 'stopped', line: said.EMERALD.refused }),
  ].map((error) => battleLine(error).line),
  ...problems.map((problem) => (problem === undefined ? '' : environmentLine(problem, PLACE).line)),
]

const SENTENCES = [
  ...texts(shared),
  ...texts(said),
  ...Object.values(SPOKEN).flat(),
  ...visitors,
  BUILDING_LINE,
]

describe('the words of Emerald in the battle room (#248)', () => {
  it('never names a tab, a button, a reload or a link that the frame lacks', () => {
    expect(SENTENCES.length).toBeGreaterThan(80)
    for (const sentence of SENTENCES) {
      // The frame has the add-on from the room's page, so this one never shows there.
      if (sentence === shared.SAID.noAddon) continue
      expect(sentence).not.toBe('')
      expect(emeraldRoomWords(sentence), sentence).not.toMatch(
        /\btabs?\b|join my battle|reload|load the page|link below/i,
      )
    }
  })

  // The prompt there asks for the game file.
  it('calls the file by one name', () => {
    for (const sentence of SENTENCES) {
      expect(emeraldRoomWords(sentence), sentence).not.toMatch(/\bdump\b/i)
    }
    expect(emeraldRoomWords(VISITOR_LINES.wrongDump.text)).toBe(
      'This file is not US Emerald. Pick your US Emerald game file.',
    )
  })

  // Reloading Showdown's page runs the add-on anew, which is what helps a page that got no port.
  it('says to reload in one sentence alone, the one of a page that got no port', () => {
    expect(emeraldRoomWords(NO_PORT)).toBe(NO_PORT)
    expect(NO_PORT).toMatch(/Reload this page/)
  })

  it('says that Emerald catches up, and why it cannot (#260)', () => {
    expect(emeraldRoomWords(said.EMERALD.catchingUp)).toBe(
      "Emerald is catching up. Pick on Showdown's buttons meanwhile.",
    )
    expect(
      emeraldRoomWords(said.errorLine(new FirstUnknownError('disguise', 'Zoroark'), false)),
    ).toBe(
      "Emerald cannot catch up with this battle, because your Zoroark's disguise hides who came in. Go on in Showdown's view.",
    )
  })

  it('says where the player goes on, and how to try again', () => {
    expect(emeraldRoomWords(said.RUN_LINE)).toBe('To give up, forfeit on Showdown.')
    expect(emeraldRoomWords(said.addonLine('something new'))).toBe(
      'Showdown did not take that pick. Pick again.',
    )
    expect(emeraldRoomWords(VISITOR_LINES.battleStopped.text)).toBe(
      "The game stopped during this battle. Go on in Showdown's view.",
    )
    expect(emeraldRoomWords(VISITOR_LINES.ownScript.text)).toBe(
      'The page could not load its game file {file}. Close the game, then press Play in Emerald again.',
    )
    expect(emeraldRoomWords(battleLine(buildFailure(NO_MEMORY)).line)).toBe(
      'This browser ran out of memory while it built the game from your game file (Out of memory). Close other programs and the game, then press Play in Emerald again.',
    )
    expect(emeraldRoomWords(battleLine(new RunFailure(instantiateFailure(NO_MEMORY))).line)).toBe(
      'This browser did not give the game the 256 MB of memory it needs (Out of memory). Close other programs and the game, then press Play in Emerald again.',
    )
    expect(emeraldRoomWords(said.moreMovesLine('Mew', 4, 24))).toBe(
      "Emerald shows 4 of Mew's 24 moves. Pick another one in Showdown's view.",
    )
  })

  // Scene: the kept file is there, and the battle reached turn 1 before the game was built.
  it('speaks of the build while the page has the file and no game yet', () => {
    const building = 'Building Emerald from your file. This takes a few seconds.'
    expect(emeraldRoomWords(BUILDING_LINE)).toBe(building)
    expect(emeraldRoomWords(said.EMERALD.noDump)).toBe(building)
  })

  it('has the room’s words for what both games say, such as a pick on Showdown (W11-27)', () => {
    expect(emeraldRoomWords(shared.OWN_LINE)).toBe(
      'You picked on Showdown. Waiting for the other player. A pick here replaces it.',
    )
    expect(emeraldRoomWords(said.errorLine(new GameTypeRefusal(3, 'multi'), false))).toBe(
      "Emerald plays single and double battles live, and this one is of the type multi. Play it in Showdown's view.",
    )
  })

  it('leaves a line that fits the frame as it is', () => {
    for (const line of [said.BAG_LINE, said.EMERALD.playing, shared.SAID.won('the tab')]) {
      expect(emeraldRoomWords(line)).toBe(line)
    }
  })

  // Emerald prints these in its text box, where another character shows as a question mark.
  it('keeps the printed lines in the charset of the game', () => {
    const printed = [said.RUN_LINE, ...ANSWERS.map(said.addonLine)].map(emeraldRoomWords)
    for (const line of printed) expect(fitCharset(line)).toEqual({ text: line })
  })
})
