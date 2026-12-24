// The test replays that run on pokebw2's real numbers (#110 lane plan D12, #139): the Gen 5 OU ones
// and one per generation of Gen 1 to 4, on build/gen5/bw2.json, which scripts/gen5-bw2.ts generates
// from the pinned checkout. The replay spec (src/gen5/backend/replays.test.ts) holds each replay's
// not-shown list on the invented numbers; a run plays the real ones, so the list must be the same
// there but for the names a room cuts short (#142), every block must fit the real room, every
// printed page (#118) must fit the real window, and the plan must build. Every replay the Gen 5
// page offers must build on them too. CI fetches the pin and generates the file before the check,
// so there a missing file fails the guard; on a machine without it the relations skip. CI's log is
// public, so every assertion compares kind names, block names, the replay's own ids and texts or
// booleans, and an error of the backend is caught, since its text could name a number of pokebw2.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { isDeepStrictEqual } from 'node:util'

import { describe, expect, it } from 'vitest'

import { PRNG } from '@pkmn/sim'

import { buildBattleScript } from '../src/script/build.ts'
import { blockRoom } from '../src/gen5/adapter.ts'
import type { Gen5Fallback } from '../src/gen5/backend/fallbacks.ts'
import { buildLiveReplay, newBlocks } from '../src/gen5/backend/live-replay.ts'
import { firstRound, playRound } from '../src/gen5/backend/live-testing.ts'
import { notShown } from '../src/gen5/backend/not-shown.ts'
import { printedCommand } from '../src/gen5/backend/printed.ts'
import type { Gen5Block, Gen5Replay } from '../src/gen5/backend/replay.ts'
import { BACKGROUNDS } from '../src/gen5/background.ts'
import { REPLAY_NUMBERS } from '../src/gen5/backend/replay.fixtures.ts'
import { numbersOf } from '../src/gen5/build-files.ts'
import type { Bw2Numbers } from '../src/gen5/bw2-numbers.ts'
import { trainerNameRooms } from '../src/gen5/direct-park.ts'
import { replayPlan } from '../src/gen5/replay-plan.ts'
import { packCommands } from '../src/gen5/server-cmd.ts'
import { classTitle } from '../src/gen5/trainer-class.ts'
import { replayTeam } from './gen5-moment-replay.ts'
import { GEN5_PATHS } from './gen5-paths.ts'

const FILE = GEN5_PATHS.bw2Json
const IDS = [
  'gen5ou-2718717830',
  'smogtours-gen5ou-862240',
  'smogtours-gen1ou-995161',
  'gen2ou-2718267553',
  'gen3ou-2717564545',
  'gen4ou-2719079523',
  'smogtours-gen5ou-996006',
  'gen5vgc2013-2715845058',
]

/** The page's list of test replays, src/web/gen5/replays.ts. Its type stays out of the scripts'
 * project, since that module reads Vite's glob through the page's list; vitest loads it as the
 * page's bundler does. */
interface PageReplays {
  GEN5_REPLAYS: readonly { id: string }[]
}

const PAGE_REPLAYS = join(GEN5_PATHS.repo, 'src', 'web', 'gen5', 'replays.ts')
const { GEN5_REPLAYS } = (await import(PAGE_REPLAYS)) as PageReplays
const OFFERED = GEN5_REPLAYS.map(({ id }) => id)

/** The not-shown list of `fallbacks` without the names that a room cuts short and the avatar. */
const listOf = (fallbacks: readonly Gen5Fallback[]) =>
  notShown(fallbacks.filter(({ kind }) => kind !== 'name' && kind !== 'avatar'))

/** The line of gen5ou-2718717830's |player| line for isolatedstar, from 0. */
const PLAYER_LINE = 4

/** An adapter address of our own; the run reads the real one from the heap. */
const ADAPTER = 0x02134000

// Scene: CI must never pass with the spec on real numbers skipped.
it.runIf(Boolean(process.env.CI))('finds build/gen5/bw2.json under CI', () => {
  expect(existsSync(FILE), 'build/gen5/bw2.json exists').toBe(true)
})

let cached: Bw2Numbers | undefined
const real = (): Bw2Numbers => (cached ??= JSON.parse(readFileSync(FILE, 'utf8')) as Bw2Numbers)

/** `build()`, or undefined where it throws: the error's text stays out of the log. */
function quietly<T>(build: () => T): T | undefined {
  try {
    return build()
  } catch {
    return undefined
  }
}

/** The replay `id` as the run builds it (scripts/gen5-moment-replay.ts). */
const replayOn = (id: string, numbers: Parameters<typeof replayTeam>[1]) =>
  replayTeam({ id, turns: undefined }, numbers).replay

const realReplay = (id: string): Gen5Replay | undefined => quietly(() => replayOn(id, real()))

type Printed = Gen5Block & { print: string }

/** The blocks of `replay` that print a page of ours. */
const printedOf = (replay: Pick<Gen5Replay, 'blocks'> | undefined): Printed[] =>
  (replay?.blocks ?? []).filter((block): block is Printed => block.print !== undefined)

/** Whether `page` stands in the real window: its lines, each line's width by font 0's advances,
 * and its characters with the terminator in the buffer's room. */
function fits(page: string, box: Bw2Numbers['textBox']): boolean {
  const lines = page.split('\n')
  const width = (line: string) => {
    let sum = 0
    for (const char of line) sum += box.advances[char] ?? Infinity
    return sum
  }
  const inLines = lines.length <= box.pageLines
  return inLines && lines.every((line) => width(line) <= box.windowWidth) && page.length < box.room
}

/** Each printed block's text with its line breaks as spaces. */
const textsOf = (blocks: readonly Printed[]) =>
  blocks.map(({ print }) => print.replaceAll('\n', ' '))

describe.skipIf(!existsSync(FILE))('the test replays that run, on the real numbers', () => {
  // Scene: the run logs the not-shown list of the real numbers beside the replay spec's. The
  // `name` rows leave both lists: the invented rooms hold fewer characters than the game's, so
  // they cut other names (#142). So does the `avatar` row: the game has more classes than the
  // invented list, and the spec of the far trainer's class below checks that row (#161).
  it.each(IDS)('give %s the not-shown list of the replay spec', (id) => {
    const replay = realReplay(id)
    expect(replay !== undefined, 'the replay builds').toBe(true)
    const invented = replayOn(id, REPLAY_NUMBERS)
    expect(listOf(replay?.fallbacks ?? [])).toEqual(listOf(invented?.fallbacks ?? []))
  })

  // Scene: isolatedstar's name holds more characters than the game's room for the player's name,
  // so the run lists it cut short at its |player| line, and no other name of the replay. The
  // assertion is a boolean: the name as shown would give the room's count.
  it('list isolatedstar’s name in gen5ou-2718717830 as the real room cuts it', () => {
    const replay = realReplay('gen5ou-2718717830')
    const { room } = trainerNameRooms(real().entry).player
    const shown = 'isolatedstar'.slice(0, room - 1)
    const detail = `the trainer's name "isolatedstar" shows as "${shown}" when a Pokémon goes back to the trainer`
    const names = (replay?.fallbacks ?? []).filter((one) => one.kind === 'name')
    const alone = isDeepStrictEqual(names, [{ line: PLAYER_LINE, kind: 'name', detail }])
    expect(alone, 'isolatedstar’s row alone, cut by the real room').toBe(true)
  })

  // Scene: the far avatar picks the class the park writes (#143). hoopster and wattson-gen3 each
  // spell a class of pokebw2's, and the VGC double's number names one of two that draw one picture
  // (#232), and 170 is Hilda, whom a tie by hand gives (#243); lorelei-lgpe spells none, and the
  // custom avatars keep the Youngster and are listed (#161). The assertions name the class in words, never its number.
  it.each(IDS)('give the far trainer of %s the class its avatar spells', (id) => {
    const named: Record<string, string> = {
      'gen2ou-2718267553': 'Pokémon Trainer F',
      'gen3ou-2717564545': 'Hoopster',
      'gen4ou-2719079523': 'Wattson',
      'gen5vgc2013-2715845058': 'Harlequin',
    }
    const opponentClass = realReplay(id)?.opponentClass
    expect(classTitle(opponentClass ?? '')).toBe(named[id] ?? 'Youngster')
    expect(opponentClass !== undefined && opponentClass in real().entry.trainerClasses).toBe(true)
    const rows = (realReplay(id)?.fallbacks ?? []).filter(({ kind }) => kind === 'avatar')
    expect(rows).toHaveLength(id in named ? 0 : 1)
  })

  // Scene: each replay plays on the background its format and ID give (#144, #222), and the
  // generated numbers hold every background of the set. The assertions name the background alone,
  // never its numbers.
  it.each(IDS)('play %s on the background its format and ID give', (id) => {
    const backgrounds: Record<string, string> = {
      'gen5ou-2718717830': 'pokemon_league_5',
      'smogtours-gen5ou-862240': 'pokemon_league_9',
      'smogtours-gen1ou-995161': 'pokemon_league_7',
      'gen2ou-2718267553': 'pokemon_league_5',
      'gen3ou-2717564545': 'pokemon_league_5',
      'gen4ou-2719079523': 'pokemon_league_5',
      'smogtours-gen5ou-996006': 'pokemon_league_7',
      'gen5vgc2013-2715845058': 'tournament_final',
    }
    expect(realReplay(id)?.background).toBe(backgrounds[id])
  })

  it('find every background of the set in the generated numbers', () => {
    const lacking = BACKGROUNDS.filter((name) => !(name in real().entry.backgrounds))
    expect(lacking).toEqual([])
  })

  // Scene: the Gen 5 page offers each of these, and a real block room or label could refuse one
  // that builds on the invented numbers; with player 2 near (#220) the names swap and each block
  // still fits. The assertions are booleans and block names.
  it.each(OFFERED)('build %s, which the Gen 5 page offers, from either side', (id) => {
    const numbers = real()
    const usual = realReplay(id)
    expect(usual !== undefined, `${id} builds`).toBe(true)
    const flipped = quietly(() => replayTeam({ id, turns: undefined, near: 'p2' }, numbers))
    const swapped = flipped?.names.player === usual?.trainers.opponent
    expect(swapped, 'player 2’s name is the near trainer’s').toBe(true)
    const wide = (flipped?.replay?.blocks ?? []).filter(
      (block) => packCommands(numbers, block.commands).length > blockRoom(numbers),
    )
    expect(wide.map((block) => block.name)).toEqual([])
  })

  // Scene: a block past the client's queue would stop the run at that block.
  it.each(IDS)('fit every block of %s into the real room', (id) => {
    const numbers = real()
    const room = blockRoom(numbers)
    const blocks = realReplay(id)?.blocks ?? []
    expect(blocks.length > 0, 'the replay has blocks').toBe(true)
    const wide = blocks.filter((block) => packCommands(numbers, block.commands).length > room)
    expect(wide.map((block) => block.name)).toEqual([])
  })

  // Scene: the page and the run scripts refuse a file of another pin or version (U7).
  it("pass the page's check of the pin and the version", () => {
    expect('numbers' in numbersOf(real()), 'the page reads the generated file').toBe(true)
  })

  // Scene: the forfeit and the winner print in the game's window, the same texts as on the
  // invented numbers, and no page runs past the window's lines or width.
  it.each(IDS)('print the texts of %s in pages that fit the real window', (id) => {
    const printed = printedOf(realReplay(id))
    expect(printed.length > 0, 'a block prints').toBe(true)
    const wide = printed.filter(({ print }) => !fits(print, real().textBox))
    expect(wide.map((block) => block.name)).toEqual([])
    expect(textsOf(printed)).toEqual(textsOf(printedOf(replayOn(id, REPLAY_NUMBERS))))
  })

  // Scene: a printed block that sent more than the carrier would stream a line of the game.
  it.each(IDS)('send the carrier alone in each printed block of %s', (id) => {
    const carrier = quietly(() => printedCommand(real()))
    expect(carrier !== undefined, 'the carrier line is found').toBe(true)
    const alone = (block: Printed) =>
      block.commands.length === 1 && isDeepStrictEqual(block.commands[0], carrier)
    expect(
      printedOf(realReplay(id))
        .filter((block) => !alone(block))
        .map(({ name }) => name),
    ).toEqual([])
  })

  // Scene: the run builds the play's plan once it has read the player's adapter.
  it.each(IDS)('build the plan of %s at an adapter address, with the text box', (id) => {
    const numbers = real()
    const replay = realReplay(id)
    expect(replay?.textBox !== undefined, 'the replay carries the text box').toBe(true)
    const plan =
      replay &&
      quietly(() =>
        replayPlan(replay, {
          adapterNumbers: numbers,
          table: numbers,
          adapter: ADAPTER,
          pin: numbers.pokebw2.commit,
        }),
      )
    expect(plan !== undefined && plan.length > 0, 'the plan builds').toBe(true)
    const pageWrites = (plan ?? []).flatMap((step) =>
      step.kind === 'write' && step.name.endsWith('-text') ? [step.name] : [],
    )
    expect(pageWrites).toEqual(printedOf(replay).map((block) => `${block.name}-text`))
  })

  // Scene: a live battle builds on the real numbers too (#177). The player's first HP drop is
  // Showdown's own number, and after each message every build keeps the blocks played and fits
  // each block into the real room. One seeded battle of LIVE_TEAMS (seed 11,12,13,14), seen by
  // the first player; the assertions name block names and HP from Showdown alone.
  // The battle plays out inside the spec, about 30 rounds: the limit stands far above its 5 s under
  // a full check's load.
  const LIVE_LIMIT = 60_000
  it(
    'build a live battle on the player’s real HP, each block in the real room',
    { timeout: LIVE_LIMIT },
    () => {
      const numbers = real()
      const room = blockRoom(numbers)
      const round = quietly(() => firstRound(numbers))
      expect(round !== undefined, 'the first round builds').toBe(true)
      const near = quietly(() => round?.drop('near', ({ hp }) => hp))
      expect(near !== undefined && near.sent === near.due, 'the drop is Showdown’s').toBe(true)
      if (round === undefined) return
      const { game, start } = round
      const from = game.seen.p1.length - 1
      const prng = new PRNG('11,12,13,14')
      for (let at = 0; at < 300 && !game.battle.ended; at++) playRound(game, prng)
      let played: readonly Gen5Block[] = []
      const logs = [...new Set(game.seen.p1.slice(from).map(({ log }) => log))]
      const faults = logs.flatMap((log, at) => {
        const script = buildBattleScript(log, 'p1')
        const blocks = quietly(() => buildLiveReplay(script, numbers, start).blocks)
        const fresh = blocks && quietly(() => newBlocks(played, blocks))
        if (fresh === undefined) return [`log ${String(at)}`]
        played = [...played, ...fresh]
        return fresh
          .filter((block) => packCommands(numbers, block.commands).length > room)
          .map(({ name }) => name)
      })
      expect(game.battle.ended, 'the battle ends').toBe(true)
      expect(played.length > 100, 'the battle plays its blocks').toBe(true)
      expect(faults).toEqual([])
    },
  )
})
