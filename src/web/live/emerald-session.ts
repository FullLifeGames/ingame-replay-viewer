// One battle's play on the Emerald page (#193): its player and, once the dump's module is built,
// its channel and run. The player holds one battle, so a new Join my battle after an end or a stop
// takes a new session, and the old one's run stops.
import type { RunFailure } from '../wasm/failures'
import type { Sound } from '../wasm/audio-opener'
import type { Built, Run } from '../wasm/run'
import { type EmeraldDeps, emeraldPlayer } from './emerald-play'
import { runChannel } from './run-channel'

export interface SessionDeps {
  readonly say: (line: string) => void
  readonly chose: EmeraldDeps['chose']
  readonly sound: () => Sound
  readonly failed: (failure: RunFailure) => void
}

export interface Session {
  readonly player: ReturnType<typeof emeraldPlayer>
  /** The module's build: the game starts once the player has its first part, in either order. */
  attach(built: Built): void
  run(): Run | undefined
  /** Whether the battle goes on: the player holds a menu or plays a part. */
  active(): boolean
  stop(): void
}

export function newSession(deps: SessionDeps): Session {
  const player = emeraldPlayer({ say: deps.say, chose: deps.chose })
  let channel: ReturnType<typeof runChannel> | undefined
  return {
    player,
    attach: (built) => {
      // A game that began keeps its run: a later dump changes nothing.
      if (channel?.run() !== undefined) return
      channel = runChannel({ built, sound: deps.sound, failed: deps.failed })
      player.picked(channel.channel)
    },
    run: () => channel?.run(),
    active: () => {
      const { phase } = player.progress()
      return phase === 'playing' || phase === 'menu'
    },
    stop: () => {
      channel?.stop()
    },
  }
}
