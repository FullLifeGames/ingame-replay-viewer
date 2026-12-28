// Which words the live page says in Showdown's battle room (#247). There the player sits in the
// Showdown tab itself, and the page has no Join my battle button. So each sentence of live play that
// names one of them gets the room's words here: "Showdown" for the page and "Showdown's view" for
// the place where the player goes on. The sentences stay where they are (../practice/live-said.ts,
// ../gen5/live-words.ts), and a page in a tab of its own says them as they stand. The room's page
// passes each line through `roomWords` as it writes it, so no state of live play knows where it
// runs. room-words.test.ts holds every sentence the room can show against this list.
//
// Some sentences never reach the room, and their words stand here or beside them all the same: that
// there is no add-on (the page makes `window.irvAddon` itself), that the player closed the Showdown
// tab (the frame goes with it), the lines of the bare live page alone (the lead, and why a press
// gave no choice), the older add-on's `reload` state, and the replay file picked as the dump.
import { LATE_LINE, OWN_LINE, SAID, UNDONE_LINE } from '../practice/live-said'
import { isRoomFrame, type PageFrame } from './room-port'

export type Words = (line: string) => string

/** The words outside the room, and those in it. A whole sentence stands before a part of one. */
const IN_ROOM: readonly (readonly [string, string])[] = [
  [SAID.noBattle, 'Reading your battle from Showdown.'],
  [SAID.unknownClient, "Showdown changed its page. Go on in Showdown's view."],
  [SAID.closed, 'You closed Showdown. Open your battle there again.'],
  [SAID.gone, 'Showdown left this battle. If it still runs, open it again.'],
  [SAID.apart, "The game and Showdown disagree on the battle. Finish it in Showdown's view."],
  [SAID.lapsed, "The game got no battle. Go on in Showdown's view."],
  [SAID.noAnswer, "Showdown has not answered your pick. Pick in Showdown's view."],
  [SAID.lost, 'Showdown missed that pick. Pick again in the game.'],
  [OWN_LINE, 'You picked on Showdown. Waiting for the other player. A pick here replaces it.'],
  [UNDONE_LINE, "You took your pick back. Pick again on Showdown's buttons."],
  [SAID.leadInShowdown, "Pick your lead in Showdown's view."],
  [SAID.refusals.repeat, 'Showdown has that pick already.'],
  [SAID.refusals.room, 'Showdown follows another battle.'],
  [SAID.refusals.offline, 'Showdown is offline. Reconnect there, then pick again.'],
  [SAID.refusals['no-battle'], 'Showdown has no battle open.'],
  // Black 2 prints this one in its text box too: no apostrophe, and no longer than outside.
  [LATE_LINE, 'You picked on Showdown first.'],
  // While Black 2 goes to the turn of a battle past turn 1 (../gen5/live-words.ts).
  ['Pick in your Showdown tab meanwhile.', "Pick on Showdown's buttons meanwhile."],
  ['Go on in your Showdown tab.', "Go on in Showdown's view."],
  // The ends of Black 2's stop and of its refusals (../gen5/live-words.ts).
  ['Finish it in your Showdown tab.', "Finish it in Showdown's view."],
  ['Play it in your Showdown tab.', "Play it in Showdown's view."],
]

/** `line` as the battle room says it. */
export const roomWords: Words = (line) =>
  IN_ROOM.reduce((said, [outside, inside]) => said.replaceAll(outside, inside), line)

/** The words of the page in `win`: in its frame the room's, or those of its game in `inRoom`, else
 * each line as it stands. */
export const wordsHere = (win: PageFrame, inRoom: Words = roomWords): Words =>
  isRoomFrame(win) ? inRoom : (line) => line
