import { Dex } from '@pkmn/dex'
import { describe, expect, it } from 'vitest'

import type { BattleScript, ScriptEvent } from '../../script/events.ts'
import { REPLAYS as TEST_REPLAYS, replayScript } from '../../script/testing.ts'
import { blockRoom } from '../adapter.ts'
import { packCommands, type ServerCommand } from '../server-cmd.ts'
import type { Gen5Fallback } from './fallbacks.ts'
import { notShown } from './not-shown.ts'
import { olderCantDetail, olderStartDetail } from './older.ts'
import { printedCommand } from './printed.ts'
import { buildGen5Replay, type Gen5Replay, PLAYED_GENS } from './replay.ts'
import { REPLAY_NUMBERS as NUMBERS } from './replay.fixtures.ts'
import census from '../../../test/fixtures/replays/smogtours-gen5ou-996006.json'

/** The test replays that play whole in Black 2: one per generation of Gen 1 to 4 (#139, D1),
 * and both Gen 5 OU ones. */
const RUN_IDS = [
  'smogtours-gen1ou-995161',
  'gen2ou-2718267553',
  'gen3ou-2717564545',
  'gen4ou-2719079523',
  'gen5ou-2718717830',
  'smogtours-gen5ou-862240',
  'smogtours-gen5ou-996006',
]

/** The winner of the census replay of #162, its first player, by the name its JSON holds: the
 * players' names of a replay that joined after #170 stay out of the specs. */
const CENSUS_WINNER = String(census.players[0])

// Built once, outside the specs' time limit.
const REPLAYS = RUN_IDS.map((id) => {
  const script = replayScript(id)
  return { id, script, replay: buildGen5Replay(script, NUMBERS, id) }
})

/** The battle scripts of every test replay of a generation Black 2 plays, by id. */
const PLAYED = TEST_REPLAYS.map(({ id }) => ({ id, script: replayScript(id) })).filter(
  ({ script }) => PLAYED_GENS.includes(script.gen),
)

/** Building the seventeen test replays of Gen 1 to 5 takes 0.7 s alone; the limit stands far above
 * it for a full check under load. */
const ALL_LIMIT = 30_000

/** `id: the error` for each script of `played` whose replay does not build. */
function unbuilt(played: readonly { id: string; script: BattleScript }[]): string[] {
  return played.flatMap(({ id, script }) => {
    try {
      buildGen5Replay(script, NUMBERS, id)
      return []
    } catch (error) {
      return [`${id}: ${(error as Error).message}`]
    }
  })
}

/** The protocol's IDs of the conditions the dex gives no name, such as `par` and `trapped`. */
const UNNAMED_IDS = new Set(
  Object.keys(Dex.data.Conditions).filter((id) => Dex.conditions.get(id).name === id),
)

/** What a detail never holds (#170): a cause in the code's words, the row kind's "does not play
 * yet" again, a side where the log line shows whose Pokémon or name it is, "the viewer" beside the
 * kind's "the game", a constant of a game, or an ID of the protocol such as `perish3`. */
const DEVELOPER_WORDS =
  /no sequence|a kind it does not play|a look alone|does not play|\byet\b|\b(?:near|far) (?:side|trainer)\b|\bthe viewer\b|\b[A-Z][A-Z0-9]*_[A-Z0-9_]+\b|\b[a-z]+\d+\b/

/** Whether `detail` holds developer's words or an unnamed ID outside the names it quotes. */
function developerWords(detail: string): boolean {
  const unquoted = detail.replace(/"[^"]*"/g, '""')
  return DEVELOPER_WORDS.test(unquoted) || unquoted.split(/\W+/).some((w) => UNNAMED_IDS.has(w))
}

/** What shows an event without a block: the park (#106) or a turn; the game shows every event
 * before the first turn itself (lane plan D3). */
const SHOWN = new Set<ScriptEvent['kind']>(['player', 'teamSize', 'battleStart', 'turn'])

/** The events whose line Black 2 lacks and that print nothing: a weather's turn (D2), the end
 * of a disguise (D14), a winner neither player is, where the game holds the last scene (#110,
 * D5), and Gen 1's Reflect on one Pokémon and partial trapping (#139, D7). A message of the
 * simulator, a winner and a tie print in the text box (#118). */
const lacksLine = (event: ScriptEvent) =>
  event.kind === 'replace' ||
  (event.kind === 'win' && event.side === undefined) ||
  (event.kind === 'weather' && event.phase === 'upkeep') ||
  (event.kind === 'effectStart' && olderStartDetail(event) !== undefined) ||
  (event.kind === 'cant' && olderCantDetail(event) !== undefined)
/** The kinds that play in a block while a part of them is listed: a bar that moves silently
 * while its line waits (D6), and a drag that plays with Roar's look (`plain`). */
const IN_PART = new Set<ScriptEvent['kind']>(['damage', 'heal', 'setHp', 'switchIn'])

const key = (event: { line: number; event?: string; kind: string }) =>
  `${event.event ?? event.kind} ${String(event.line)}`

/** The fallbacks of the events, by key, with how often each event is listed. */
function listedOf(fallbacks: readonly Gen5Fallback[]): Map<string, number> {
  const listed = new Map<string, number>()
  for (const one of fallbacks) {
    if ('event' in one) {
      listed.set(key(one), (listed.get(key(one)) ?? 0) + 1)
    }
  }
  return listed
}

const isTurnCheck = ({ command }: ServerCommand) => command === 'SC_OP_CONDITION_TURN_CHECK'

/** Where each event of the script stands: shown without a block, in a block, listed. */
function placesOf(script: BattleScript, replay: Gen5Replay) {
  const listed = listedOf(replay.fallbacks)
  // The turn check of the conditions (#202) shows nothing, so a turn's line stays shown by the turn.
  const showing = replay.blocks.filter(({ commands }) => !commands.every(isTurnCheck))
  const inBlocks = new Set(showing.flatMap((block) => block.lines))
  const firstTurn = script.events.findIndex((event) => event.kind === 'turn')
  return script.events.map((event, i) => ({
    event,
    shown: SHOWN.has(event.kind) || i < firstTurn,
    inBlock: inBlocks.has(event.line),
    listed: listed.get(key(event)) ?? 0,
  }))
}

// Scene: the Gen 5 page offers every test replay of Gen 1 to 5 (#139), so each must build on the
// invented numbers as the page builds it.
describe('the test replays of Gen 1 to 5', () => {
  it('build each one', { timeout: ALL_LIMIT }, () => {
    expect(PLAYED.map(({ script }) => script.gen).toSorted()).toEqual([
      1, 2, 2, 3, 3, 3, 3, 3, 3, 3, 3, 4, 4, 5, 5, 5, 5,
    ])
    expect(unbuilt(PLAYED)).toEqual([])
  })

  // Scene: a visitor reads the "Not shown" rows of a Gen 2 battle with Perish Song and Sleep Talk
  // (#170). Each detail says in plain words why the game does not show the line, once.
  it(
    'list no detail in a developer’s words, with a constant or an ID',
    { timeout: ALL_LIMIT },
    () => {
      const found = PLAYED.flatMap(({ id, script }) =>
        buildGen5Replay(script, NUMBERS, id).fallbacks.flatMap(({ line, detail }) =>
          developerWords(detail) ? [`${id} ${String(line)}: ${detail}`] : [],
        ),
      )
      expect(found).toEqual([])
    },
  )

  // Scene: the Gen 2 replay that misses most logs its misses with no target, as Gen 1 does
  // (#139, D7); each plays as the miss of its move's target, a miss of a move that Sleep Talk
  // calls too (#162).
  it('play each miss with no target of smogtours-gen2ou-993907', () => {
    const script = replayScript('smogtours-gen2ou-993907')
    const misses = script.events.filter((one) => one.kind === 'miss' && one.target === undefined)
    expect(misses).toHaveLength(8)
    const { fallbacks } = buildGen5Replay(script, NUMBERS, 'smogtours-gen2ou-993907')
    expect(fallbacks.filter((one) => 'event' in one && one.event === 'miss')).toEqual([])
  })
})

// Scene: isolatedstar's name holds more characters than the invented room for the player's name,
// so Black 2 shows it cut short and the list names it at its |player| line (#142, plan D11).
describe('the names of gen5ou-2718717830', () => {
  it('list isolatedstar’s name, cut short, at its player line', () => {
    const replay = REPLAYS.find(({ id }) => id === 'gen5ou-2718717830')?.replay
    const trainers = (replay?.fallbacks ?? []).filter(
      (one) => one.kind === 'name' && one.detail.includes('trainer'),
    )
    expect(trainers).toEqual([
      {
        line: 4,
        kind: 'name',
        detail: `the trainer's name "isolatedstar" shows as "isola" when a Pokémon goes back to the trainer`,
      },
    ])
  })
})

// Scene: the replay spec of #107 and #139. The test replays that run go through the backend; each
// event plays in a block, is shown by the park, the game or a turn, or is listed as not shown, and
// the list names why by its kind.
describe('the test replays that run', () => {
  it('give each event one place: a block, the park, the game, a turn or the list', () => {
    for (const { script, replay } of REPLAYS) {
      expect(new Set(script.events.map(key)).size).toBe(script.events.length)
      const places = placesOf(script, replay)
      expect(places.filter((place) => place.listed > 1).map(({ event }) => key(event))).toEqual([])
      const count = (place: (typeof places)[number]) =>
        Number(place.shown) + Number(place.inBlock) + place.listed
      // A silent bar (D6) or a `plain` drag is both: it plays in a block, and a part of it waits
      // in the list.
      const inPart = (place: (typeof places)[number]) =>
        IN_PART.has(place.event.kind) && place.inBlock && place.listed === 1 && !place.shown
      const misplaced = places.filter((place) => count(place) !== 1 && !inPart(place))
      expect(misplaced.map(({ event }) => key(event))).toEqual([])
      expect(replay.fallbacks.filter((one) => one.kind === 'line').map(key)).toEqual(
        script.events.filter(lacksLine).map(key),
      )
    }
  })

  it('play the leads’ hits in blocks, each within the room of a block', () => {
    const room = blockRoom(NUMBERS)
    for (const { replay } of REPLAYS) {
      expect(replay.blocks.length).toBeGreaterThan(0)
      const sizes = replay.blocks.map((block) => packCommands(NUMBERS, block.commands).length)
      expect(sizes.filter((size) => size > room)).toEqual([])
      expect(replay.blocks.map((block) => block.name)).toEqual(
        replay.blocks.map((_, i) => `b${String(i + 1)}`),
      )
    }
  })

  // #118, criterion 3: the forfeit and the winner print after the last turn's blocks, each in a
  // block of its own that sends the carrier alone.
  it('print the forfeit and the winner, each in a block of its own at the end', () => {
    const carrier = printedCommand(NUMBERS)
    const printed = Object.fromEntries(
      REPLAYS.map(({ id, script, replay }) => {
        const ends = script.events.filter((e) => e.kind === 'message' || e.kind === 'win')
        const last = replay.blocks.slice(-ends.length)
        expect(last.map((block) => block.lines)).toEqual(ends.map((event) => [event.line]))
        expect(last.every((block) => block.commands.length === 1)).toBe(true)
        expect(last.map((block) => block.commands[0])).toEqual(ends.map(() => carrier))
        const before = replay.blocks.slice(0, -ends.length)
        expect(before.filter((block) => block.print !== undefined)).toEqual([])
        return [id, last.map((block) => block.print)]
      }),
    )
    expect(printed).toEqual({
      'smogtours-gen1ou-995161': ['koalacancee forfeited.', 'DADDY TAUROS won the battle!'],
      'gen2ou-2718267553': ['denyro lost due to inactivity.', 'GSCKING won the battle!'],
      'gen3ou-2717564545': ['chronosxsonorhc forfeited.', 'oldsmellybastard won the battle!'],
      'gen4ou-2719079523': ['Model Magneton won the battle!'],
      'gen5ou-2718717830': ['isolatedstar forfeited.', 'abc2158 won the battle!'],
      'smogtours-gen5ou-862240': ['Monai forfeited.', 'tizio potente ao won the battle!'],
      'smogtours-gen5ou-996006': [`${CENSUS_WINNER} won the battle!`],
    })
  })

  // The list that #118 leaves for Gen 5: nothing unplayed, only the weather's turns and the one
  // member each log reveals nothing of (#139, D4). A Gen 1 or 2 lead holds no ability, so
  // no Pressure shows as it comes in (D2). A side that shows fewer members than its team size
  // lists `team` (D5). Gen 1's misses with no target and its sleeps by the move play, and its
  // Reflect on one Pokémon is a line Black 2 lacks (D7). Each
  // name past the invented rooms is a `name` row (#142): they hold fewer characters than the
  // game's, so most species' names count here too. A far avatar that spells none of the invented
  // classes is an `avatar` row (#161), as hoopster is here and not in the game. A tie by hand
  // gives gen2ou's Hilda a class, so it has none (#243).
  it('list what does not show by its kind and by event kind', () => {
    const lists = Object.fromEntries(
      REPLAYS.map(({ id, replay }) => [id, notShown(replay.fallbacks)]),
    )
    expect(lists).toEqual({
      'smogtours-gen1ou-995161': {
        name: { party: 5 },
        avatar: { party: 1 },
        line: { effectStart: 2 },
      },
      'gen2ou-2718267553': {
        name: { party: 5 },
        set: { party: 1 },
        team: { party: 1 },
      },
      'gen3ou-2717564545': {
        name: { party: 10 },
        avatar: { party: 1 },
        line: { weather: 4 },
        team: { party: 1 },
      },
      'gen4ou-2719079523': {
        name: { party: 10 },
        line: { weather: 6 },
        set: { party: 2 },
      },
      'gen5ou-2718717830': {
        name: { party: 9 },
        avatar: { party: 1 },
        line: { weather: 10 },
        set: { party: 1 },
      },
      'smogtours-gen5ou-862240': {
        name: { party: 7 },
        avatar: { party: 1 },
        line: { weather: 15 },
        set: { party: 1 },
      },
      'smogtours-gen5ou-996006': {
        name: { party: 7 },
        avatar: { party: 1 },
        line: { weather: 6 },
      },
    })
  })
})
