// The game's sound in Showdown's battle room (#247): off while the frame is out of sight, and off
// while the player turned it off with the bar's button. One rule holds both reasons, so the sound
// comes back once neither holds, and the player's choice stands after a visit elsewhere. The game's
// page brings the way to silence its game. This module silences again at each look, so a source that
// starts or comes back meanwhile stays silent too. Nothing is stored.

export interface Sound {
  hush(): void
  restore(): void
  /** Why the game has no sound at all, once its page knows that. */
  silent?(): string | undefined
}

export interface RoomSilence {
  /** The frame went out of sight, or came back. */
  away(gone: boolean): void
  /** The player pressed the button; true when the sound is off by it now. */
  toggle(): boolean
  look(): void
}

export function roomSilence(sound: Sound): RoomSilence {
  let gone = false
  let off = false
  const apply = (was: boolean) => {
    if (gone || off) sound.hush()
    else if (was) sound.restore()
  }
  return {
    away: (now) => {
      const was = gone || off
      gone = now
      apply(was)
    },
    toggle: () => {
      const was = gone || off
      off = !off
      apply(was)
      return off
    },
    look: () => {
      if (gone || off) sound.hush()
    },
  }
}
