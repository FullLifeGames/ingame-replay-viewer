// Helpers for the battle script's specs: the test replays and short battle logs around them.

import { buildBattleScript } from './build'
import type { BattleScript, ScriptEvent } from './events'
import { readReplay } from './replay'
import type { PokemonRef, Side } from './types'

const DIR = '../../test/fixtures/replays/'

const singles = import.meta.glob('../../test/fixtures/replays/*.json', {
  eager: true,
  import: 'default',
})

const doubles = import.meta.glob('../../test/fixtures/replays/doubles/*.json', {
  eager: true,
  import: 'default',
})

const logsIn = (files: Readonly<Record<string, unknown>>, dir: string) =>
  Object.entries(files).map(([path, json]) => {
    const { log } = readReplay(json)
    return { id: path.slice(dir.length, -'.json'.length), log }
  })

/** The test replays from #2, by id; each is a single. */
export const REPLAYS = logsIn(singles, DIR)

/**
 * The doubles replays from #157, by id. Their own folder keeps them out of the runs that
 * play every test replay, and off the Gen 5 page.
 */
export const DOUBLES_REPLAYS = logsIn(doubles, `${DIR}doubles/`)

/** The battle log of a test replay, single or double. */
function logOf(id: string): string {
  const replay = [...REPLAYS, ...DOUBLES_REPLAYS].find((candidate) => candidate.id === id)
  if (replay === undefined) {
    throw new Error(`no test replay ${id}`)
  }
  return replay.log
}

const scripts = new Map<string, BattleScript>()

/** The battle script of a test replay, built once per spec file. */
export function replayScript(id: string): BattleScript {
  const script = scripts.get(id) ?? buildBattleScript(logOf(id))
  scripts.set(id, script)
  return script
}

const PLAYERS = ['|player|p1|Alice|1|', '|player|p2|Bob|2|', '|teamsize|p1|6', '|teamsize|p2|6']
const LEADS = [
  '|start',
  '|switch|p1a: Dugtrio|Dugtrio, M|100/100',
  '|switch|p2a: Tyranitar|Tyranitar, M|100/100',
]

/** The index of the first line after the intro and the two leads of `scriptOf`. */
export const NEXT = 1 + PLAYERS.length + LEADS.length

/** The battle script of a short log of generation `gen`, as `scriptOf` builds it. */
function scriptOfGen(gen: number, lines: readonly string[]): BattleScript {
  const intro = [`|gen|${String(gen)}`, ...PLAYERS]
  return buildBattleScript(`${[...intro, ...LEADS, ...lines].join('\n')}\n`)
}

/** The battle script of a short log: Alice's Dugtrio meets Bob's Tyranitar, then `lines`. */
export const scriptOf = (...lines: string[]): BattleScript => scriptOfGen(3, lines)

/** The same short log in Gen 5, for the lines only a later generation writes (#117). */
export const gen5ScriptOf = (...lines: string[]): BattleScript => scriptOfGen(5, lines)

/** The same short log in Gen 7, for the Z-Move lines only Gen 7 writes (#131). */
export const gen7ScriptOf = (...lines: string[]): BattleScript => scriptOfGen(7, lines)

/** The same short log in Gen 8, for the Dynamax lines only Gen 8 writes (#135). */
export const gen8ScriptOf = (...lines: string[]): BattleScript => scriptOfGen(8, lines)

/** The same short log in Gen 9, for an ability that came later still, such as Lingering Aroma. */
export const gen9ScriptOf = (...lines: string[]): BattleScript => scriptOfGen(9, lines)

const DOUBLES_INTRO = [
  '|gen|5',
  '|gametype|doubles',
  ...PLAYERS,
  '|start',
  '|switch|p1a: Dugtrio|Dugtrio, M|100/100',
  '|switch|p1b: Skarmory|Skarmory, M|100/100',
  '|switch|p2a: Tyranitar|Tyranitar, M|100/100',
  '|switch|p2b: Zapdos|Zapdos|100/100',
]

/** The index of the first line after the intro and the four leads of `doublesScriptOf`. */
export const DOUBLES_NEXT = DOUBLES_INTRO.length

/**
 * The log of a short double: Alice's Dugtrio and Skarmory meet Bob's Tyranitar and Zapdos, each
 * side's left one first, then `lines` (#157).
 */
export const doublesLogOf = (...lines: string[]): string =>
  `${[...DOUBLES_INTRO, ...lines].join('\n')}\n`

/** The battle script of the short double of `doublesLogOf`. */
export const doublesScriptOf = (...lines: string[]): BattleScript =>
  buildBattleScript(doublesLogOf(...lines))

/** The events of `script` from the given lines on. */
export function eventsFrom(script: BattleScript, line: number): ScriptEvent[] {
  return script.events.filter((event) => event.line >= line)
}

/** The events of one log line. */
export function eventsAt(script: BattleScript, line: number): ScriptEvent[] {
  return script.events.filter((event) => event.line === line)
}

/** The team member of `side` with the given name, as a reference. */
export function refIn(script: BattleScript, side: Side, name: string): PokemonRef {
  const index = script.teams[side].findIndex((member) => member.name === name)
  if (index === -1) {
    throw new Error(`no ${name} on the ${side} side`)
  }
  return { side, index }
}

/**
 * What no detail of a dropped line may hold: a word of the code (a keyword or positional
 * argument, a rule) or a kind of Showdown's protocol between bars (#197).
 */
export const DEVELOPER_WORDS = /keyword argument|positional argument|\bno rule\b|\|[-a-z]+\|/
