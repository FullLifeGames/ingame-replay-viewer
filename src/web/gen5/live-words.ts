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
import type { PlaceReason } from '../../live/answer.ts'
import { type FirstUnknown, FirstUnknownError } from '../../live/first-unknown.ts'
import { GameTypeRefusal } from '../../script/errors.ts'
import { LATE_LINE } from '../practice/live-said.ts'

// The lines both games' live pages say.
export {
  LATE_LINE,
  LIVE_ENDED,
  LIVE_WAITING,
  OWN_LINE,
  SENT_LINE,
  showdownLine,
  UNDONE_LINE,
} from '../practice/live-said.ts'

export const LIVE_LOADING = 'Loading the numbers for live play.'
export const LIVE_STARTING = 'Your battle is ready. Starting Black 2.'
export const LIVE_PLAYING = 'Black 2 plays your battle.'

/** Over the game while it boots. */
export const STARTS = 'Starting Black 2'
/** The status line while the game goes to the turn of a battle past turn 1 (#260). */
export const CATCHING_UP = 'Black 2 is catching up. Pick in your Showdown tab meanwhile.'

/** The status line while a round plays: the late line while the round prints it (D7). */
export const playingLine = (print: string | undefined): string =>
  print === LATE_LINE ? LATE_LINE : LIVE_PLAYING

/** The sentence when the page stops following the battle: what the player does first, then why. */
export const stopLine = (why: string) =>
  `Black 2 stopped following this battle. Your picks here no longer reach Showdown. Finish it in your Showdown tab. Reason: ${why}.`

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

/** What a player does with a battle Black 2 does not play. */
const PLAY = 'Play it in your Showdown tab.'

/** Why Black 2 does not play a battle at all, before the emulator starts. */
export function refusedLine(refusal: Refusal): string {
  const play = PLAY
  switch (refusal.kind) {
    case 'preview':
      return `Black 2 plays battles with Team Preview only. ${play}`
    case 'gen':
      return `Black 2 plays Gen 5 battles only, and this one is Gen ${String(refusal.gen)}. ${play}`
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

/** Why Black 2 does not play a triple, a rotation battle and their like, by Showdown's word for it. */
const gameTypeLine = (gameType: string) =>
  `Black 2 plays singles and doubles only, and Showdown calls this battle "${gameType}". ${PLAY}`

/** What hides the battle's first request, by the Pokémon `who` of the player's. */
const FIRST_WHY: Readonly<Record<FirstUnknown, (who: string) => string>> = {
  disguise: (who) => `your ${who}'s disguise hides who came in`,
  alike: (who) => `you have two Pokémon named ${who}`,
  forme: (who) => `your ${who} changed its forme`,
  item: (who) => `the battle's log does not show what item your ${who} held at the start`,
  copied: (who) => `your ${who} copied moves`,
  order: (who) => `the battle's log does not show when your ${who} came in`,
  party: () => "the battle's log does not show how your party got into its order",
}

/** Why Black 2 does not come to the turn of a battle past turn 1. */
const lateLine = ({ why, who }: FirstUnknownError) =>
  `Black 2 cannot catch up with this battle, because ${FIRST_WHY[why](who)}. Go on in your Showdown tab.`

/** The status line for an error of the build or the play: a refusal or a stop by its words, else
 * the stop with the error's message. */
export function errorLine(error: unknown): string {
  if (error instanceof GameTypeRefusal) return gameTypeLine(error.gameType)
  if (error instanceof FirstUnknownError) return lateLine(error)
  if (error instanceof LiveRefusalError) return refusedLine(error.refusal)
  if (error instanceof LiveStopError) return stopLine(stopWhy(error.stop))
  return stopLine((error as Error).message)
}

/** The line Black 2 prints when the player's pick has no answer, before the menu opens again. */
const REFUSALS: Readonly<Record<PlaceReason, string>> = {
  able: 'That Pokemon has not fainted. Pick a fainted one.',
  absent: 'That slot is empty. Pick again.',
  active: 'That Pokemon is already in battle. Pick another.',
  disabled: 'That move is disabled. Pick another move.',
  fainted: 'That Pokemon has fainted. Pick another.',
  gimmick: 'Black 2 has no Terastallization.',
  locked: 'Your Pokemon must use its move again.',
  other: 'Pick a move or a Pokemon.',
  trapped: 'Your Pokemon cannot switch out now.',
  wait: 'Wait for your foe to choose.',
  none: 'Pick a Pokemon to send in.',
  target: 'That move needs another target. Pick again.',
  twice: 'You picked that Pokemon twice. Pick another.',
}

/** The player's places in a double, as the bottom screen shows them. */
const PLACES = ['Left Pokemon: ', 'Right Pokemon: ']

/** The reasons whose words differ at a turn's menu, where no one is sent in. */
const TURN_REFUSALS: Partial<Record<PlaceReason, string>> = {
  none: 'Pick a move or a Pokemon.',
}

/** The line for a pick with no answer; in a double it names the Pokemon at `place`, and a turn's
 * menu (`turn`) gives its own words where the pick is a move or a switch. */
export const refusalLine = (reason: PlaceReason, place?: number, turn = false): string =>
  `${place === undefined ? '' : (PLACES[place] ?? '')}${(turn ? TURN_REFUSALS[reason] : undefined) ?? REFUSALS[reason]}`
