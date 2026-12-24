// Showdown's own music and cries while the game shows in the battle room (#247): off, so the
// player hears the game alone, and as the player's setting has it after. Both clients play them
// through one object on the window, `BattleSound`, and keep the setting under `mute`, which
// `Dex.prefs` reads in both. The change check watches these names.

import { isRecord } from '../../live/relay'

export interface ShowdownSound {
  /** Turns the sound off. The view calls it at each look, since a change in Showdown's options
   * while the game shows turns the sound on again. */
  hush(): void
  /** Gives the sound back as the player's setting has it now. */
  restore(): void
}

interface BattleSound {
  readonly muted: boolean
  setMute(muted: boolean): void
}

const isSound = (value: unknown): value is BattleSound =>
  isRecord(value) && typeof value.muted === 'boolean' && typeof value.setMute === 'function'

/** The player's own setting; one that is not there counts as on, as Showdown has it. */
function isMuted({ Dex }: { readonly Dex?: unknown }): boolean {
  if (!isRecord(Dex) || typeof Dex.prefs !== 'function') return false
  return (Dex as { prefs(name: string): unknown }).prefs('mute') === true
}

/** The sound of the client on `win`. */
export function showdownSound(win: {
  readonly BattleSound?: unknown
  readonly Dex?: unknown
}): ShowdownSound {
  let hushed = false
  const sound = () => (isSound(win.BattleSound) ? win.BattleSound : undefined)
  return {
    hush: () => {
      const own = sound()
      if (own === undefined || own.muted) return
      own.setMute(true)
      hushed = true
    },
    restore: () => {
      if (hushed) sound()?.setMute(isMuted(win))
      hushed = false
    },
  }
}
