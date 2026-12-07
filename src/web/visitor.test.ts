import { describe, expect, it } from 'vitest'

import replay994052 from '../../test/fixtures/replays/smogtours-gen3ou-994052.json'
import { PLAYED_GENS_TEXT } from '../gen3/backend'
import { Gen3Error, GenerationRefusal } from '../gen3/errors'
import { SlotError } from '../patch/slot'
import { buildBattleScript } from '../script/build'
import { AlikeRefusal, GameTypeRefusal, ScriptError } from '../script/errors'
import { readReplay } from '../script/replay'
import { downloadedFile, jsonFile, rawLog, replayPage } from '../script/saved-replay-testing'
import { fetchBytes, fetchJson } from './fetch'
import { messageOf } from './message'
import { createReplayChoice, failed, type ReplayPlace } from './replay-choice'
import { pickFailureLine, PLAYED_FORMATS, VISITOR_LINES, visitorLine } from './visitor'
import { RunFailure } from './wasm/failures'

const REPORT = 'Report it with the link below.'
const RELOAD = 'Reload the page. If it fails again, report it with the link below.'
const STREAM = 'Could not turn the replay into a stream'
const EXAMPLE: ReplayPlace = { source: 'example', replay: 'smogtours-gen3ou-994052' }

/** The value `work` throws. */
function caught(work: () => unknown): unknown {
  try {
    work()
  } catch (error) {
    return error
  }
  throw new Error('the work threw nothing')
}

/** The refusal of a pick that fails. */
const refusalOf = (pick: Promise<unknown>): Promise<unknown> =>
  pick.then(
    () => {
      throw new Error('the pick did not fail')
    },
    (error: unknown) => error,
  )

/** A file as the page's file input hands it on. */
const fileOf = (name: string, text: string, size = text.length) => ({
  name,
  size,
  text: () => Promise.resolve(text),
})

/** A stand-in for the browser's fetch that answers every URL with `answer`. */
const answering = (answer: Response | Error) => () =>
  answer instanceof Error ? Promise.reject(answer) : Promise.resolve(answer)

const SHOWDOWN_URL = 'https://replay.pokemonshowdown.com/gen3ou-1.json'
const HTML_PAGE = '<!DOCTYPE html>\n<html><body>Not here</body></html>'
const SAVED_TRIPLES = readReplay({
  ...replay994052,
  log: replay994052.log.replace('|gametype|singles', '|gametype|triples'),
})
const TRIPLES_LINE =
  'This replay is not a singles or doubles battle (Showdown calls it "triples"). The viewer plays singles and doubles for now.'

describe('visitorLine for the replay', () => {
  it('names every generation the backend plays, VGC and Champions among them (#86, #88, #125, #131, #135, #168)', () => {
    expect(PLAYED_FORMATS).toBe('Gen 1 to 9 singles and doubles, VGC and Champions among them')
  })

  // No log reaches the generation refusal since Gen 8 plays (#135), so the spec builds one.
  it('gives a generation refusal the generation line', () => {
    const refusal = new GenerationRefusal(10, PLAYED_GENS_TEXT)
    const link: ReplayPlace = { source: 'link', replay: 'gen10ou-1' }
    expect(visitorLine(failed(STREAM, refusal, link))).toEqual({
      line: `This replay is a Gen 10 battle. The viewer plays ${PLAYED_FORMATS}.`,
      detail: `${STREAM}: the stream plays ${PLAYED_GENS_TEXT} battles, this one is Gen 10`,
      report: false,
      replay: 'gen10ou-1',
    })
  })

  it('reads the generation from the refusal, never from its message', () => {
    const refusal = Object.assign(new GenerationRefusal(10, PLAYED_GENS_TEXT), {
      message: 'this one is Gen 9',
    })
    expect(visitorLine(refusal).line).toMatch(/^This replay is a Gen 10 battle\./)
  })

  it('gives a triples log the game type line, from the typed refusal (#160)', () => {
    const refusal = caught(() => buildBattleScript('|gametype|triples\n'))
    expect(visitorLine(refusal)).toEqual({
      line: TRIPLES_LINE,
      detail: messageOf(refusal),
      report: false,
    })
  })

  // Scene: line 42 brings in a second Pokémon that the log names as one of its team mates (#171).
  it('gives two alike in one team the alike line, with no report link', () => {
    const refusal = new AlikeRefusal(41)
    expect(visitorLine(refusal)).toEqual({
      line:
        "At line 42, this replay's battle log names two Pokémon of one team the same way, by name " +
        'and details. The viewer cannot tell them apart.',
      detail: messageOf(refusal),
      report: false,
    })
  })

  // A file's |gametype| line can be megabytes long; the line holds 120 characters of it.
  it('cuts a long game type to 120 characters', () => {
    const line = visitorLine(new GameTypeRefusal(0, 'x'.repeat(5_000_000))).line
    expect(line).toContain(`"${'x'.repeat(119)}…"`)
    expect(line.length).toBeLessThan(250)
  })

  it('gives a link whose JSON holds no replay the link line, and names the trimmed link', async () => {
    const choice = createReplayChoice(() => Promise.resolve({ id: 'x' }))
    const refusal = await refusalOf(choice.loadReplay(' gen3ou-1 '))
    expect(visitorLine(refusal)).toEqual({
      line: 'Showdown sent no replay for this link. Check the link and try again.',
      detail: messageOf(refusal),
      report: false,
      replay: 'gen3ou-1',
    })
  })

  it('gives a file that holds no replay the file line, and no kind to report', async () => {
    const choice = createReplayChoice(() => Promise.reject(new Error('offline')))
    const refusal = await refusalOf(choice.loadFile(fileOf('notes.txt', 'Bring snacks.')))
    expect(visitorLine(refusal)).toEqual({
      line:
        'This file holds no Showdown replay. The viewer reads a replay saved with "Download replay", ' +
        "a saved replay page, a battle log, or a replay's JSON file.",
      detail: messageOf(refusal),
      report: false,
      replay: 'a file of no known kind',
    })
  })

  it.each([
    [downloadedFile(SAVED_TRIPLES), 'a replay saved with "Download replay"'],
    [replayPage(SAVED_TRIPLES), 'a saved replay page'],
    [rawLog(SAVED_TRIPLES), 'a battle log'],
    [jsonFile(SAVED_TRIPLES), "a replay's JSON file"],
  ])('names the kind of a saved file, never its name: %#', async (text, kind) => {
    const choice = createReplayChoice(() => Promise.reject(new Error('offline')))
    const refusal = await refusalOf(choice.loadFile(fileOf('My replay.html', text)))
    expect(visitorLine(refusal)).toMatchObject({ report: false, replay: kind })
    expect(visitorLine(refusal).line).toBe(TRIPLES_LINE)
  })

  // A phone that drops the network while the page fetches the example's file (#59).
  it('asks for the example again when its file does not load, with no report', async () => {
    const choice = createReplayChoice(() => Promise.reject(new Error('offline')))
    const gone = new TypeError('Failed to fetch dynamically imported module: /fixture.json')
    const broken = { id: 'broken', load: () => Promise.reject(gone) }
    const refusal = await refusalOf(choice.pickTestReplay(broken))
    expect(visitorLine(refusal)).toEqual({
      line: 'The page could not load this example. Check your connection and pick it again.',
      detail: `Could not load the example replay broken: ${gone.message}`,
      report: false,
      replay: 'broken',
    })
  })

  it('keeps the line of an example that loads but holds a log the viewer cannot follow', async () => {
    const choice = createReplayChoice(() => Promise.reject(new Error('offline')))
    const triples = replay994052.log.replace('|gametype|singles', '|gametype|triples')
    const example = {
      id: 'triples',
      load: () => Promise.resolve({ ...replay994052, log: triples }),
    }
    const refusal = await refusalOf(choice.pickTestReplay(example))
    expect(visitorLine(refusal).line).toMatch(/^This replay is not a singles or doubles battle /)
  })

  it('counts the line of a ScriptError from one, in the line and in "Details"', () => {
    const refusal = failed(STREAM, new ScriptError(41, 'the HP "x" does not parse'), EXAMPLE)
    expect(visitorLine(refusal)).toEqual({
      line: `The viewer cannot follow line 42 of this replay's battle log. ${REPORT}`,
      detail: `${STREAM}: line 42: the HP "x" does not parse`,
      report: true,
      replay: EXAMPLE.replay,
    })
  })

  // The tester's two scenes (#59), by link and as a JSON file: one number for one line.
  const NOBODY = {
    ...replay994052,
    log: replay994052.log.replace('|turn|1\n', '|turn|1\n|-damage|p1a: Nobody|50/100\n'),
  }
  const TRIPLES = {
    ...replay994052,
    log: replay994052.log.replace('|gametype|singles', '|gametype|triples'),
  }
  it.each([
    ['a Pokémon that never appeared', 29, NOBODY, 'no Pokémon "p1a: Nobody" has appeared'],
    ['the game type triples', 3, TRIPLES, 'the game type "triples" is not singles or doubles'],
  ])(
    'gives %s on line %i the same number in the line and in "Details"',
    async (_, number, json, reason) => {
      expect(json.log.split('\n')[number - 1]).toMatch(/^\|(?:-damage|gametype)\|/)
      const choice = createReplayChoice(() => Promise.resolve(json))
      const file = fileOf('mine.json', jsonFile(readReplay(json)))
      for (const pick of [() => choice.loadReplay('gen3ou-1'), () => choice.loadFile(file)]) {
        const { line, detail } = visitorLine(await refusalOf(pick()))
        if (number === 29)
          expect(line).toContain(`line ${String(number)} of this replay's battle log`)
        expect(detail).toContain(`line ${String(number)}: ${reason}`)
      }
    },
  )

  it('gives any other Gen3Error and a stream the slot cannot hold the game line', () => {
    const game = `The game cannot show this replay. ${REPORT}`
    expect(visitorLine(new Gen3Error('the party holds 7 Pokémon'))).toMatchObject({ line: game })
    const write = new SlotError('the stream has 40000 bytes, the replay slot holds 16')
    expect(visitorLine(failed('Could not write the replay into the ROM', write))).toEqual({
      line: game,
      detail: `Could not write the replay into the ROM: ${write.message}`,
      report: true,
    })
    const run = new RunFailure({ kind: 'write', line: 'Could not write the replay: too long' })
    expect(visitorLine(run, EXAMPLE)).toMatchObject({ line: game, replay: EXAMPLE.replay })
  })

  it("prefers the place a SessionError names over the caller's, inside nested steps", () => {
    const inner = failed(STREAM, new Gen3Error('x'), EXAMPLE)
    const outer = failed('Could not start', inner)
    const link: ReplayPlace = { source: 'link', replay: 'gen3ou-1' }
    expect(visitorLine(outer, link)).toMatchObject({ report: true, replay: EXAMPLE.replay })
    expect(visitorLine(outer, link).detail).toBe(`Could not start: ${STREAM}: x`)
  })
})

describe('visitorLine for a fetch', () => {
  const showdown = async (answer: Response | Error) =>
    visitorLine(await refusalOf(fetchJson(SHOWDOWN_URL, answering(answer))))

  it('says Showdown has no such replay on a 404, without the HTML body', async () => {
    const line = await showdown(new Response(HTML_PAGE, { status: 404 }))
    expect(line).toEqual({
      line: 'Showdown has no replay with this ID.',
      detail: `${SHOWDOWN_URL} answered 404: <!DOCTYPE html>`,
      report: false,
    })
  })

  it('names Showdown when it gave no answer', async () => {
    expect((await showdown(new TypeError('Failed to fetch'))).line).toBe(
      'The page could not reach replay.pokemonshowdown.com. Check your connection and try again.',
    )
  })

  it('gives another status of Showdown with the status', async () => {
    expect((await showdown(new Response('', { status: 503 }))).line).toBe(
      'Showdown could not send this replay (503). Try again later.',
    )
  })

  it('gives an answer of Showdown that is no JSON the link line', async () => {
    expect((await showdown(new Response('oops'))).line).toBe(
      'Showdown sent no replay for this link. Check the link and try again.',
    )
  })

  it("names the page's own file and its status, never the HTML body of a refused fetch", async () => {
    const path = 'wasm/irv-emerald-wasm.bps'
    const refusal = await refusalOf(
      fetchBytes(path, answering(new Response(HTML_PAGE, { status: 500 }))),
    )
    const line = visitorLine(refusal)
    expect(line).toEqual({
      line: `The page could not load its game file irv-emerald-wasm.bps (500). ${RELOAD}`,
      detail: `${path} answered 500: <!DOCTYPE html>`,
      report: true,
    })
    expect(line.line).not.toContain('<')
  })

  it("says no answer for the page's own file that got none", async () => {
    const refusal = await refusalOf(fetchJson('rom/replay-slot.json', answering(new TypeError())))
    expect(visitorLine(refusal).line).toMatch(/^The page could not load its game file /)
    expect(visitorLine(refusal).line).toContain('replay-slot.json (no answer)')
  })
})

// #129: the line of a failed pick, a Load or a file names the game that plays, or what Start plays.
describe('pickFailureLine', () => {
  const MISSING = 'Showdown has no replay with this ID.'
  const PLAYED = 'Gen 3 OU: A Welcome Guest vs xXEricXx (994052)'
  const HELD = 'Gen 3 OU: dataexpunged vs Halbert Simpson (994086)'
  const missing = () =>
    refusalOf(fetchJson(SHOWDOWN_URL, answering(new Response('', { status: 404 }))))

  // D10 a: the emulator page cannot tell END, so its line holds before END and after it.
  it('says that the emulator holds the replay, on a page that cannot tell END', async () => {
    const shown = pickFailureLine(await missing(), { replay: PLAYED, tellsEnd: false }, HELD)
    expect(shown.line).toBe(`${MISSING} The emulator holds ${PLAYED}.`)
  })

  it('says that the game plays on, on a page that tells END, and names no Start', async () => {
    const shown = pickFailureLine(await missing(), { replay: PLAYED, tellsEnd: true }, HELD)
    expect(shown.line).toBe(`${MISSING} The game plays on with ${PLAYED}.`)
  })

  it('keeps "The game keeps" out of every line', () => {
    for (const { text } of Object.values(VISITOR_LINES)) expect(text).not.toMatch(/\bkeeps\b/)
  })

  // D12 a: a refused file before any run, then Start plays the replay the list still shows.
  it('names what Start plays while no game plays and the page holds a pick', async () => {
    const shown = pickFailureLine(await missing(), undefined, HELD)
    expect(shown).toMatchObject({ line: `${MISSING} Start plays ${HELD}.`, report: false })
  })

  it('stays as it is while no game plays and the page holds no pick', async () => {
    expect(pickFailureLine(await missing(), undefined, undefined).line).toBe(MISSING)
  })

  it('cuts a long label of the held pick to 120 characters', async () => {
    const shown = pickFailureLine(await missing(), undefined, 'x'.repeat(5000))
    expect(shown.line).toBe(`${MISSING} Start plays ${'x'.repeat(119)}….`)
  })
})
