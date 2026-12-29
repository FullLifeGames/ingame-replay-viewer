// Every sentence of live play in Emerald (#193) that the shared words in
// src/web/practice/live-said.ts lack: the page's status line, and the lines of ours that Emerald
// prints in its text box before a menu opens again.
import { FirstUnknownError } from '../../live/first-unknown'
import { GameTypeRefusal } from '../../script/errors'
import { LATE_LINE, LIVE_ENDED, LIVE_WAITING, PICK_WAITS, SAID } from '../practice/live-said'
import { type EmeraldRefusal, EmeraldRefusalError, LIVE_GEN } from './emerald-start'
import { KEY_TABLE } from './keys'
import { catchingUpLine, lateLine } from './late-words'

/** The status line while live play goes on. */
export const EMERALD = {
  ready: 'Pick your US Emerald dump, then press Join my battle.',
  built:
    'Your dump is US Emerald, and the page built the game from it. ' +
    'Press Join my battle once your battle is under way in your Showdown tab.',
  waiting: LIVE_WAITING,
  noDump: 'Your battle is ready. Pick your Emerald dump to play it here.',
  starting: 'Your battle is ready. Starting Emerald.',
  catchingUp: catchingUpLine('Emerald'),
  catchingUpWaits: `Emerald is catching up. ${PICK_WAITS}`,
  playing: 'Emerald plays your battle.',
  waits: PICK_WAITS,
  late: LATE_LINE,
  revive: 'Pick the Pokémon to revive in the game.',
  ended: LIVE_ENDED,
  refused: 'Emerald stopped: it refused a part of your battle. Finish it in your Showdown tab.',
} as const

/** The keyboard's key for the game's B. */
const BACK_KEY = KEY_TABLE.find(({ key }) => key === 'B')?.shown ?? 'B'

const PLAY_THERE = 'Play it in your Showdown tab.'

/** The generation of which Emerald plays the Random Battle alone (#259). */
const RANDOM_GEN = 8

/** What the battle is, where its generation rules it out. */
const generationOf = (gen: number): string =>
  gen === RANDOM_GEN ? `another Gen ${String(gen)} format` : `Gen ${String(gen)}`

/** Why Emerald does not play a battle live, before the game starts. */
function refusedLine(refusal: EmeraldRefusal): string {
  switch (refusal.kind) {
    case 'gen':
      return `Emerald plays Gen ${String(LIVE_GEN)} battles and Gen ${String(RANDOM_GEN)}'s Random Battle live, and this one is ${generationOf(refusal.gen)}. ${PLAY_THERE}`
    case 'preview':
      return `Emerald plays Gen ${String(LIVE_GEN)} battles with Team Preview, Random Battles and Random Doubles. ${PLAY_THERE}`
  }
}

/** An error's message as a sentence. */
const sentenceOf = (message: string): string =>
  `${message.charAt(0).toUpperCase()}${message.slice(1)}${/[.!?]$/.test(message) ? '' : '.'}`

/** The status line for an error of the build or the play. `started` says whether the game plays the
 * battle already. */
export function errorLine(error: unknown, started: boolean): string {
  if (error instanceof EmeraldRefusalError) return refusedLine(error.refusal)
  if (error instanceof FirstUnknownError) return lateLine('Emerald', error)
  if (error instanceof GameTypeRefusal) {
    return `Emerald plays single and double battles live, and this one is of the type ${error.gameType}. ${PLAY_THERE}`
  }
  const what = started ? 'stopped following' : 'cannot play'
  const why = sentenceOf((error as Error).message)
  return `Emerald ${what} this battle. ${why} Finish it in your Showdown tab.`
}

/** Why the play stops at a message of Showdown's that the page cannot read. */
export const UNREAD = 'It cannot read what Showdown sent.'

/** What Emerald prints for the two entries of its menu that a Showdown battle has no answer for. */
export const BAG_LINE = 'A Showdown battle has no Bag. Pick a move or a Pokémon.'
export const RUN_LINE = 'To give up, forfeit in your Showdown tab.'

/** The line before the menu of a recharge turn, which any move passes. */
export const rechargeLine = (name: string) => `${name} must recharge. Any move passes this turn.`

/** The status line of a menu whose request offers what the menu cannot (#252), by the offer. */
export const OWN_BUTTONS = {
  ultra: "To Ultra Burst, pick this turn on Showdown's own buttons.",
  mega: "To Mega Evolve, pick this turn on Showdown's own buttons.",
  zmove: "To use a Z-Move, pick this turn on Showdown's own buttons.",
} as const

/** The status line while the menu of `name` is open in a double, and where B leads when it goes back
 * to the first Pokémon, `first`. The key is B's in keys.ts. A `forced` menu asks for the Pokémon
 * that takes the place of `name`, and there B leads to the left place: its Pokémon may have
 * fainted. */
export function askLine(name: string, { first, forced }: { first?: string; forced: boolean }) {
  const asks = forced ? `Pick who comes in for ${name}.` : `Pick for ${name}.`
  if (first === undefined) return asks
  return `${asks} ${BACK_KEY} goes back to ${forced ? 'the left place' : first}.`
}

/** The status line of the left place's list when one Pokémon is left for both places (#261). */
export const LEFT_OR_EMPTY = `Pick who comes in on the left. ${BACK_KEY} leaves the left place empty.`

/** The status line while a menu is open that shows `shown` of the `count` moves of `name`. */
export const moreMovesLine = (name: string, shown: number, count: number) =>
  `Emerald shows ${String(shown)} of ${name}'s ${String(count)} moves. Pick another one in your Showdown tab.`

/** A refusal of the add-on that this page does not know. */
export const UNKNOWN_REFUSAL = 'Your Showdown tab did not take that pick. Pick again.'

/** What Emerald prints when the add-on refused a pick, or the Showdown tab lost it (`lost`). */
export function addonLine(refusal: string): string {
  if (refusal === 'lost') return SAID.lost
  return (SAID.refusals as Partial<Record<string, string>>)[refusal] ?? UNKNOWN_REFUSAL
}
