// The sentence that Black 2's page shows in the game's place in Showdown's battle room (#247): why
// the game stopped or did not start, or that it waits for a click. The core stands still while the
// browser holds its sound, which a press outside the frame may not open; a game whose frames go on
// needs no click. Pure: in-room.ts looks at the game twice a second.
import type { LiveProgress } from '../../gen5/hook.ts'

export const NO_PORT =
  'The add-on did not connect this page to your battle. Reload this page. If that does not help, install the add-on again.'
export const START_SOUND = 'Click the game to start it.'
export const NO_WEBGL = 'Black 2 needs WebGL, and this browser has it turned off.'
export const NO_START = "Black 2 did not start. Go on in Showdown's view."

/** What a look at the game finds. */
export interface Look {
  /** The add-on handed no port in its time. */
  readonly alone: boolean
  /** EmulatorJS reported the game's start. */
  readonly started: boolean
  /** EmulatorJS gave up: for want of WebGL, or for another reason. */
  readonly failed: 'webgl' | 'other' | undefined
  /** The sentence with which live play stopped. */
  readonly stopped: string | undefined
  /** The state of the game's `AudioContext`, once it has one. */
  readonly audio: string | undefined
  /** The core's frame counter. */
  readonly frame: number
}

export interface Note {
  readonly kind: 'failed' | 'stopped' | 'sound'
  readonly text: string
}

/** Whether the game is over, so the bar offers to close it: it played the battle to its end or
 * stopped, or it never started. `phase` is the page's own progress, since the add-on tells the end
 * of the battle while the game still plays. */
export function isOver(phase: LiveProgress['phase'] | undefined, failed: Look['failed']): boolean {
  return phase === 'ended' || phase === 'stopped' || failed !== undefined
}

/** The note after the look `now`, with `last` the look before it. */
export function roomNote(now: Look, last: Look | undefined): Note | undefined {
  if (now.alone) return { kind: 'failed', text: NO_PORT }
  if (now.stopped !== undefined) return { kind: 'stopped', text: now.stopped }
  if (now.failed !== undefined) {
    return { kind: 'failed', text: now.failed === 'webgl' ? NO_WEBGL : NO_START }
  }
  const still = now.started && last?.started === true && now.frame === last.frame
  return still && now.audio === 'suspended' ? { kind: 'sound', text: START_SOUND } : undefined
}
