// The game's sound while a jump is on its way (#223): the gain of each of EmulatorJS's audio
// sources at 0, and each back to what it was after. A source that the game makes under the cover
// starts at full gain, so it gets the gain of a source from before (#242). EmulatorJS's own setVolume would write its
// settings, and a suspended audio context can hold the core, so the gains are set directly. A gain
// that EmulatorJS writes while the game is silent is the visitor's (the volume slider, Unmute), and
// it stands afterwards. Its writes of 0 (Mute, the slider at 0) come with `muted`.

interface Gain {
  value: number
}

/** The parts of EmulatorJS that the sound reads. */
export interface SoundGame {
  muted?: boolean
  gameManager?:
    | { Module: { AL?: { currentCtx?: { sources?: object | undefined } | undefined } | undefined } }
    | undefined
}

interface Source {
  gain?: { gain?: Gain } | undefined
}

/** The gains of the sources there are now; none before the game has sound. */
function gainsOf(game: SoundGame | undefined): Gain[] {
  const sources = game?.gameManager?.Module.AL?.currentCtx?.sources
  if (sources === undefined) return []
  return Object.values(sources as Record<string, Source>).flatMap((source) =>
    source.gain?.gain ? [source.gain.gain] : [],
  )
}

export interface GameSound {
  hush: () => void
  restore: () => void
}

/** `sound` for each of several that silence the game on their own, as the cover and the room's
 * button do (#260): it comes back once none of them holds it silent any more. */
export function sharedSound(sound: GameSound): () => GameSound {
  const holders = new Set<object>()
  return () => {
    const holder = {}
    return {
      hush: () => {
        holders.add(holder)
        sound.hush()
      },
      restore: () => {
        if (holders.delete(holder) && holders.size === 0) sound.restore()
      },
    }
  }
}

export function gameSound(game: () => SoundGame | undefined): GameSound {
  const hushed = new Map<Gain, number>()
  /** The gain of a source that was there before a cover, or that was written since. */
  let known: number | undefined
  /** True until the cover's first silencing: what is there then was there before it. */
  let first = true
  return {
    hush: () => {
      const gains = gainsOf(game())
      for (const gain of gains) {
        // A 0 on a source seen already is the page's own.
        if (!(hushed.has(gain) ? gain.value !== 0 : first)) continue
        hushed.set(gain, gain.value)
        if (gain.value !== 0) known = gain.value
      }
      for (const gain of gains) {
        if (!hushed.has(gain)) hushed.set(gain, known ?? gain.value)
        gain.value = 0
      }
      first = false
    },
    restore: () => {
      const muted = game()?.muted === true
      for (const [gain, before] of hushed) if (gain.value === 0 && !muted) gain.value = before
      hushed.clear()
      first = true
    },
  }
}
