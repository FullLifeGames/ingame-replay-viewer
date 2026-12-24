// What the Showdown half tells inside its tab about the battle it follows: the room, the
// turn it stands at and whether it ended. It goes to the add-on's own code in that tab and into no store.

import type { Followed as Battle } from '../../live/follow'

export interface Followed {
  /** The battle the half follows now, or none. */
  followed(): Battle | undefined
  /** Calls `listener` at each change from now on; `followed` says what is there already. */
  onFollowed(listener: (battle: Battle | undefined) => void): void
}

export interface Teller {
  readonly followed: Followed
  /** Tells the listeners what `read` gives, if that changed since the last time. */
  tell(): void
}

export function teller(read: () => Battle | undefined): Teller {
  const listeners: ((battle: Battle | undefined) => void)[] = []
  let told: string | undefined
  return {
    followed: {
      followed: read,
      onFollowed: (listener) => {
        listeners.push(listener)
      },
    },
    tell: () => {
      const battle = read()
      const now = JSON.stringify(battle)
      if (now === told) return
      told = now
      for (const listener of listeners) {
        try {
          listener(battle)
        } catch {
          // An error of one listener must reach neither the others nor the half's own work.
        }
      }
    },
  }
}
