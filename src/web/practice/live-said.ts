// Every sentence of live play about the Showdown tab and the add-on: the bare live page shows them
// (live.ts), and the Gen 5 page shows them in its line for the Showdown tab (#178, D3). Below them,
// the lines that the live pages of Black 2 and Emerald share (#193).

import type { answerTo, PlaceReason } from '../../live/answer'
import type { PickPlace } from '../../live/own-pick'
import type { BattleValue, SentValue } from '../../live/relay'

type Reason = Extract<ReturnType<typeof answerTo>, { reason: unknown }>['reason']
type Refusal = NonNullable<SentValue['refused']>

const REINSTALL = 'This page and your add-on differ. Install the add-on again.'

/** Every sentence of the live page. */
export const SAID = {
  noAddon: 'Install the add-on, then reload this page.',
  noBattle: 'Start or open your battle in your Showdown tab.',
  unknownClient: 'Showdown changed its page. Play on in the Showdown tab.',
  closed: 'You closed your Showdown tab. Open your battle there again.',
  gone: 'Your Showdown tab left this battle. If it still runs, open it there again.',
  apart: 'This page and your Showdown tab disagree on the battle. Finish it in the Showdown tab.',
  tie: 'The battle ended in a tie.',
  won: (name: string) => `${name} won.`,
  lapsed: 'Press Join my battle again.',
  unread: 'The game cannot read your battle. Finish it in your Showdown tab.',
  noAnswer: 'Open your Showdown tab once, then come back.',
  lost: 'Your Showdown tab missed that pick. Pick again in the game.',
  leadInShowdown: 'Pick your lead in the Showdown tab.',
  reasons: {
    able: 'That Pokémon has not fainted. Pick a fainted one.',
    absent: 'That slot is empty.',
    active: 'That Pokémon is in battle already.',
    disabled: "You can't use that move this turn.",
    double: 'This page plays single battles only.',
    fainted: 'That Pokémon has fainted.',
    gimmick: "Your Pokémon can't do that this turn. Pick again.",
    locked: 'Your Pokémon has to use its move again.',
    none: 'That Pokémon still needs a pick.',
    other: 'Showdown asks for another kind of pick.',
    target: 'That move cannot aim there. Pick again.',
    trapped: "Your Pokémon can't switch out.",
    twice: 'You already picked that Pokémon for the other place.',
    wait: 'Wait for the other player.',
  } satisfies Record<Reason | PlaceReason, string>,
  refusals: {
    late: 'That turn has passed. Pick again.',
    repeat: 'Your Showdown tab sent that pick already.',
    // The page sends only what the relay's rule passes, so a `kind` means an older add-on.
    kind: REINSTALL,
    room: 'Your Showdown tab follows another battle.',
    offline: 'Your Showdown tab is offline. Reconnect there, then pick again.',
    'no-battle': 'Your Showdown tab has no battle open.',
    version: REINSTALL,
    shape: REINSTALL,
  } satisfies Record<Refusal, string>,
}

/** The sentence for each state of the Showdown tab but `playing`. */
export const STATE_SAID: Record<Exclude<BattleValue['state'], 'playing'>, string> = {
  // Only an add-on from before the stall's fix writes `reload`, and a reload of the tab does not
  // fix it: it needs the new add-on.
  reload: REINSTALL,
  'unknown-client': SAID.unknownClient,
  closed: SAID.closed,
  gone: SAID.gone,
}

/** The status line of a game's live page before the battle's first menu, and after its end. */
export const LIVE_WAITING = 'Waiting for your battle to reach turn 1.'
export const LIVE_ENDED = 'The battle is over.'

/** The line when the Showdown tab chose before the game's pick reached it (#177, D7). */
export const LATE_LINE = 'Your Showdown tab chose first.'

/** The line after a pick went to Showdown, until the game goes on (#230). */
export const SENT_LINE = 'Sent to Showdown. Waiting for the other player.'

/** The line while the other player picks a Pokémon and the game shows what came before (#265). */
export const PICK_WAITS = 'Waiting for the other player to pick a Pokémon.'

/** The line while a pick made among Showdown's own buttons answers the open request (#247). */
export const OWN_LINE =
  'You picked in your Showdown tab. Waiting for the other player. A pick here replaces it.'

/** Its words where no pick in the game replaces that one: on Black 2's top screen, and while a game
 * catches up with a battle (#260). */
export const OWN_WAITS = 'You picked on Showdown. Waiting for the other player.'

/** The same two for a pick that the server held as the tab joined, such as after a reload: it may
 * have been made in the game, so they name no place (#270). */
export const HELD_LINE = 'Your pick stands. Waiting for the other player. A pick here replaces it.'
export const HELD_WAITS = 'Your pick stands. Waiting for the other player.'

/** The line of a pick that stands, by the place it was made in: `menu` where a pick in the game
 * replaces it, `waits` where none does. */
export const PICK_LINES: Record<PickPlace, { readonly menu: string; readonly waits: string }> = {
  showdown: { menu: OWN_LINE, waits: OWN_WAITS },
  unknown: { menu: HELD_LINE, waits: HELD_WAITS },
}

/** Where the player picks while the game's own menu is open and no other line speaks: a frame may
 * cover Showdown's buttons. `NEXT_HERE` where the menu asks for a Pokémon to send in. */
export const PICK_HERE = 'Pick in the game.'
export const NEXT_HERE = 'Pick your next Pokémon in the game.'

/** Why a pick that stands waits while its game is not at the battle yet: it starts at turn 1 and
 * has not opened its first menu, or it is catching up with the battle's turn. */
export type PickWay = 'starting' | 'catching'

/** The lines of a pick that stands meanwhile, for `game`, by the place it was made in. */
export function wayLines(game: string): Record<PickPlace, Record<PickWay, string>> {
  const after = (first: string) => ({
    starting: `${first} ${game} is starting.`,
    catching: `${first} ${game} is catching up.`,
  })
  return { showdown: after('You picked on Showdown.'), unknown: after('Your pick stands.') }
}

/** The line after the player took the game's pick back with Showdown's Cancel: the game's menu is
 * closed, so the next pick is made there (#260). The battle room says it in its own words
 * (../live/room-words.ts). */
export const UNDONE_LINE = 'You took your pick back. Pick again in your Showdown tab.'

/** Showdown's own refusal of a choice, as a game prints it: the text after the bracket. The add-on
 * keeps the text of a pick made on Showdown to itself, and leaves the bracket alone (#270). */
export const showdownLine = (error: string): string =>
  error.replace(/^\[[^\]]*\]\s*/, '') || 'Showdown refused your pick.'
