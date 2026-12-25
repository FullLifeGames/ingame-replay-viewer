// What Emerald's page says in Showdown's battle room (#248), beside the words that both games share
// (room-words.ts): the lines of emerald-words.ts and of ../visitor.ts that name a tab, a button, a
// reload or a link which the frame lacks. This list stands apart, since emerald-words.ts brings the
// species data with it, which Black 2's page does not need. emerald-room-words.test.ts holds every
// sentence of the two modules against it. Some of them never reach the frame: the page there asks
// for the game file by itself and joins without a press.
import { LIVE_WAITING } from '../practice/live-said'
import { BUILDING_LINE } from '../status'
import { JOIN_AGAIN } from '../wasm/failures'
import { EMERALD, RUN_LINE, UNKNOWN_REFUSAL } from './emerald-words'
import { VISITOR_LINES } from '../visitor'
import { roomWords, type Words } from './room-words'

const BUILDING = 'Building Emerald from your file. This takes a few seconds.'
const PLAY_AGAIN = 'then press Play in Emerald again.'
const CLOSE_OTHERS = `Close other programs and the game, ${PLAY_AGAIN}`

/** The words outside the room, and those in it. A whole sentence stands before a part of one. */
const IN_ROOM: readonly (readonly [string, string])[] = [
  [EMERALD.ready, 'Pick your US Emerald game file.'],
  [EMERALD.built, LIVE_WAITING],
  // The page there has the file before it joins, so the build alone is missing.
  [EMERALD.noDump, BUILDING],
  [BUILDING_LINE, BUILDING],
  [RUN_LINE, 'To give up, forfeit on Showdown.'],
  [UNKNOWN_REFUSAL, 'Showdown did not take that pick. Pick again.'],
  ['Pick another one in your Showdown tab.', "Pick another one in Showdown's view."],
  [
    'Reload the page. If it fails again, report it with the link below.',
    `Close the game, ${PLAY_AGAIN}`,
  ],
  ['Report it with the link below.', "Go on in Showdown's view."],
  // The two remedies for a refused memory (../wasm/failures.ts).
  [`Close other tabs or apps, then ${JOIN_AGAIN}.`, CLOSE_OTHERS],
  ['Close other tabs or apps, then load the page again and pick your dump.', CLOSE_OTHERS],
  // The prompt there asks for the game file, so no sentence says dump.
  [VISITOR_LINES.wrongDump.text, 'This file is not US Emerald. Pick your US Emerald game file.'],
  ['your dump', 'your game file'],
]

/** `line` as Emerald's page says it in the battle room. */
export const emeraldRoomWords: Words = (line) =>
  IN_ROOM.reduce((said, [outside, inside]) => said.replaceAll(outside, inside), roomWords(line))
