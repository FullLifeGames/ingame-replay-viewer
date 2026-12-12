// Every sentence of live play in Black 2 (#177), in one place: the page's status line, and the
// lines of ours that Black 2 prints in its text box. A line for the text box keeps to the font's
// characters, so it writes "Pokemon" without the accent.
import {
  LiveRefusalError,
  LiveStopError,
  type PlayStop,
  type Refusal,
  type SpreadRefusal,
} from '../../gen5/backend/live-refusal.ts'
import { MAX_EVS } from '../../gen5/backend/live-spread.ts'
import type { LiveReason } from '../../gen5/live-round.ts'

export const LIVE_LOADING = 'Loading the numbers for live play.'
export const LIVE_WAITING = 'Waiting for your battle to reach turn 1.'
export const LIVE_STARTING = 'Your battle is ready. Starting Black 2.'
export const LIVE_PLAYING = 'Black 2 plays your battle.'
export const LIVE_ENDED = 'The battle is over.'

/** The line Black 2 prints when the Showdown tab chose before the game's pick reached it (D7). */
export const LATE_LINE = 'Your Showdown tab chose first.'

/** The status line when the page stops following the battle. */
export const stopLine = (why: string) =>
  `Black 2 stopped following this battle: ${why}. Finish it in your Showdown tab.`

/** The status line when the build files did not load. */
export const loadFailedLine = (why: string) => `Live play did not load: ${why}.`

/** Why Black 2 cannot build a member of the player's team. */
function spreadWhy({ who, stat, hiddenPower }: SpreadRefusal): string {
  if (stat !== undefined) {
    return `Black 2 cannot give ${who} its ${stat.name} of ${String(stat.value)}: no IV, EV and nature reach it at level ${String(stat.level)}.`
  }
  const power = hiddenPower === undefined ? '' : ` and Hidden Power ${hiddenPower}`
  return `Black 2 cannot give ${who} its stats${power} within ${String(MAX_EVS)} EVs.`
}

/** Why Black 2 does not play a battle at all, before the emulator starts. */
export function refusedLine(refusal: Refusal): string {
  const play = 'Play it in your Showdown tab.'
  switch (refusal.kind) {
    case 'level':
      return `Black 2 plays your team at level 100 only, and ${refusal.name} is level ${String(refusal.level)}. ${play}`
    case 'illusion':
      return `Black 2 cannot follow ${refusal.name}: Illusion hides it in the log. ${play}`
    case 'preview':
      return `Black 2 plays battles with Team Preview only. ${play}`
    case 'gen':
      return `Black 2 plays Gen 5 battles only, and this one is Gen ${String(refusal.gen)}. ${play}`
    case 'double':
      return `Black 2 plays singles only, and this battle is a double. ${play}`
    case 'turn':
      return `Black 2 joins a battle at its first turn only, and this one is at turn ${String(refusal.turn)}. ${play}`
    case 'move':
      return `Black 2 does not know the move ${refusal.id} of your team. ${play}`
    case 'spread':
      return `${spreadWhy(refusal)} ${play}`
  }
}

/** Why Black 2 stopped following a battle it played, for the stop's line. */
function stopWhy(stop: PlayStop): string {
  switch (stop.kind) {
    case 'move':
      return `you picked ${stop.move} in Black 2, and your Pokémon on Showdown does not know it`
    case 'slot':
      return `the game holds ${stop.game} in slot ${String(stop.slot)} of your team, and Showdown holds ${stop.showdown} there`
  }
}

/** The status line for an error of the build or the play: a refusal or a stop by its words, else
 * the stop with the error's message. */
export function errorLine(error: unknown): string {
  if (error instanceof LiveRefusalError) return refusedLine(error.refusal)
  if (error instanceof LiveStopError) return stopLine(stopWhy(error.stop))
  return stopLine((error as Error).message)
}

/** The line Black 2 prints when the player's pick has no answer, before the menu opens again. */
const REFUSALS: Readonly<Record<LiveReason, string>> = {
  absent: 'That slot is empty. Pick again.',
  active: 'That Pokemon is already in battle. Pick another.',
  disabled: 'That move is disabled. Pick another move.',
  double: 'Black 2 plays singles only.',
  fainted: 'That Pokemon has fainted. Pick another.',
  locked: 'Your Pokemon must use its move again.',
  other: 'Pick a move or a Pokemon.',
  tera: 'Black 2 has no Terastallization.',
  trapped: 'Your Pokemon cannot switch out now.',
  wait: 'Wait for your foe to choose.',
  none: 'Pick a Pokemon to send in.',
}

export const refusalLine = (reason: LiveReason): string => REFUSALS[reason]

/** Showdown's own refusal of a choice, as Black 2 prints it: the text after the bracket. */
export const showdownLine = (error: string): string => error.replace(/^\[[^\]]*\]\s*/, '')
