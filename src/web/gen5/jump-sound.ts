// The game's sound while a jump is on its way (#223): the gain of each of EmulatorJS's audio
// sources at 0, and each back to what it was after. EmulatorJS's own setVolume would write its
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

export function gameSound(game: () => SoundGame | undefined): {
  hush: () => void
  restore: () => void
} {
  const hushed = new Map<Gain, number>()
  return {
    hush: () => {
      for (const gain of gainsOf(game())) {
        if (!hushed.has(gain) || gain.value !== 0) hushed.set(gain, gain.value)
        gain.value = 0
      }
    },
    restore: () => {
      const muted = game()?.muted === true
      for (const [gain, before] of hushed) if (gain.value === 0 && !muted) gain.value = before
      hushed.clear()
    },
  }
}
