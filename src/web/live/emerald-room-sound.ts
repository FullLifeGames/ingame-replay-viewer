// Emerald's sound in Showdown's battle room (#248). There the player pressed a button of Showdown's
// page and none of ours, so the browser may hold the sound until a press in the frame, and a
// machine without an audio device holds it for good. Neither holds the game: it waits three seconds
// at most, then runs on in silence under a note that a click or any key ends. Over plain http a
// browser has no audio worklet: Emerald plays without sound there and says so once, in the same
// place, until a press or for ten seconds. The bar's sound button keeps the sentence as its title.
import { type AudioOpener, type Silence, silenceOf, type Sound } from '../wasm/audio-opener'
import type { Note } from './room-note'

/** How long the game's start waits for the sound, from the page's load on. */
export const HELD_MS = 3000
/** How long the sentence on a game without sound stands over the game. */
export const READ_MS = 10_000

export const CLICK_FOR_SOUND = 'Click the game for its sound.'
export const HTTP_LINE =
  'Emerald plays without sound, because this Showdown page came over http. Open it over https to hear the game.'
export const withoutSound = (reason: string): string => `Emerald plays without sound: ${reason}.`

const TOO_LATE: Silence = { reason: 'the page could not open its audio in time', words: '' }
const INSECURE: Silence = { reason: 'the page came over http', words: '' }

/** The game's sound for the bar (room-silence.ts), and what the page asks of it beside that. */
interface RoomAudio {
  readonly hush: () => void
  readonly restore: () => void
  readonly silent: () => string | undefined
  /** The sound for the run: once it plays, and after HELD_MS in any case. */
  readonly ready: Promise<Sound>
  /** One look: the sentence over the game, if any. */
  readonly note: () => Note | undefined
  /** The player's press, which ends the note for good. */
  readonly wake: () => void
}

/** The context, asked to play or to rest; a refusal leaves it as it is, and the next look tells. */
const ask = (context: AudioContext, what: 'resume' | 'suspend'): void => {
  context[what]().catch(() => undefined)
}

/** Resolves with the opener's sound once it plays, or after HELD_MS with what there is by then. A
 * context goes to `came` as soon as it exists; one that comes later is closed. */
function soundInTime(
  opener: Pick<AudioOpener, 'openNow'>,
  came: (sound: Sound) => void,
): Promise<Sound> {
  return new Promise((resolve) => {
    let held: Sound | undefined
    let late = false
    setTimeout(() => {
      late = true
      if (held === undefined) came(TOO_LATE)
      resolve(held ?? TOO_LATE)
    }, HELD_MS)
    const take = (sound: Sound) => {
      if (late) {
        if (!('reason' in sound)) sound.close().catch(() => undefined)
        return
      }
      held = sound
      if ('reason' in sound) resolve(sound)
      else {
        const plays = () => {
          resolve(sound)
        }
        // A second ask, for its promise alone: it settles once the context plays.
        sound.resume().then(plays, plays)
      }
      came(sound)
    }
    opener.openNow().then(take, (error: unknown) => {
      take(silenceOf('the page could not open its audio', error))
    })
  })
}

/** The page's sound; `secure` says whether the page has an audio worklet at all, and `run` gives
 * the run once the game started. */
export function roomAudio(
  opener: Pick<AudioOpener, 'openNow'>,
  secure: boolean,
  run: () => { readonly silence: Silence | undefined } | undefined,
): RoomAudio {
  let sound: Sound | undefined = secure ? undefined : INSECURE
  let hushed = false
  let pressed = false
  /** The looks in a row that found the sound held. */
  let looks = 0
  let saidAt: number | undefined
  const context = () => (sound === undefined || 'reason' in sound ? undefined : sound)
  const came = (now: Sound) => {
    sound = now
    const opened = context()
    if (hushed && opened !== undefined) ask(opened, 'suspend')
  }
  const silent = (): string | undefined => {
    if (!secure) return HTTP_LINE
    const why = sound !== undefined && 'reason' in sound ? sound : run()?.silence
    return why === undefined ? undefined : withoutSound(why.reason)
  }
  const told = (text: string): Note | undefined => {
    saidAt ??= performance.now()
    return performance.now() - saidAt < READ_MS ? { kind: 'sound', text } : undefined
  }
  return {
    ready: secure ? soundInTime(opener, came) : Promise.resolve(INSECURE),
    hush: () => {
      hushed = true
      const opened = context()
      if (opened !== undefined) ask(opened, 'suspend')
    },
    restore: () => {
      hushed = false
      const opened = context()
      if (opened !== undefined) ask(opened, 'resume')
    },
    silent,
    note: () => {
      if (run() === undefined || pressed) return undefined
      const reason = silent()
      if (reason !== undefined) return told(reason)
      looks = !hushed && context()?.state === 'suspended' ? looks + 1 : 0
      return looks > 1 ? { kind: 'sound', text: CLICK_FOR_SOUND } : undefined
    },
    wake: () => {
      pressed = true
      const opened = context()
      if (!hushed && opened !== undefined) ask(opened, 'resume')
    },
  }
}
