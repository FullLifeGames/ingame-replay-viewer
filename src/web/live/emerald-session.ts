// One battle's play on the Emerald page (#193): its player and, once the dump's module is built,
// its channel and run. The player holds one battle, so a new Join my battle after an end or a stop
// takes a new session, and the old one's run stops.
import type { RunFailure } from '../wasm/failures'
import type { LiveParties } from '../wasm/live-channel'
import type { Outcome } from '../wasm/reads'
import type { Built, Run } from '../wasm/run'
import type { GameChannel } from './emerald-parts'
import type { EmeraldDeps } from './emerald-page'
import { emeraldPlayer } from './emerald-play'

export interface SessionDeps {
  readonly say: (line: string) => void
  readonly chose: EmeraldDeps['chose']
  readonly notShown: EmeraldDeps['notShown']
  readonly words?: EmeraldDeps['words']
  readonly kept?: EmeraldDeps['kept']
  /** Starts the game's channel for `built`; a failed run calls `failed`. run-channel.ts does it. */
  readonly open: (built: Built, failed: (failure: RunFailure) => void) => RunHandle
  /** Shows a run's failure. */
  readonly failed: (failure: RunFailure) => void
}

/** A game's channel and its run. */
export interface RunHandle {
  readonly channel: GameChannel
  run(): Run | undefined
  /** The outcome the game's END set; `none` before it. */
  outcome(): Outcome
  /** Both parties as the game held them when its last menu opened; none before it. */
  parties(): LiveParties | undefined
  stop(): void
}

export interface Session {
  readonly player: ReturnType<typeof emeraldPlayer>
  /** The module's build: the game starts once the player has its first part, in either order. */
  attach(built: Built): void
  run(): Run | undefined
  /** The game's own outcome, `none` before its END or without a game. */
  outcome(): Outcome
  /** The game's parties at its last menu, none before it or without a game. */
  parties(): LiveParties | undefined
  /** Whether the battle goes on: the player holds a menu or plays a part. */
  active(): boolean
  stop(): void
}

export function newSession(deps: SessionDeps): Session {
  // After a failed run the session is over, and the player's lines stay off the page, so the
  // failure's sentence stays until the next press or pick.
  let failed = false
  const player = emeraldPlayer({
    say: (line) => {
      if (!failed) deps.say(line)
    },
    chose: deps.chose,
    notShown: (rows) => {
      if (!failed) deps.notShown(rows)
    },
    words: deps.words,
    kept: deps.kept,
  })
  let channel: RunHandle | undefined
  return {
    player,
    attach: (built) => {
      // A game that began keeps its run: a later dump changes nothing.
      if (channel?.run() !== undefined) return
      channel = deps.open(built, (failure) => {
        failed = true
        deps.failed(failure)
      })
      player.picked(channel.channel)
    },
    run: () => channel?.run(),
    outcome: () => channel?.outcome() ?? 'none',
    parties: () => channel?.parties(),
    active: () => {
      const { phase } = player.progress()
      return !failed && (phase === 'playing' || phase === 'menu')
    },
    stop: () => {
      channel?.stop()
    },
  }
}
