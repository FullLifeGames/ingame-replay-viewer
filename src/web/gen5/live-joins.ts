// Who of the foe's Pokémon has joined a live Random Battle in Black 2 (#269). Without Team Preview
// the foe's party starts with those the log has shown and a placeholder for each other
// (../../gen5/backend/live-random.ts). A foe that shows later is due to join: the page writes it over
// its placeholder at the head of the next run that plays blocks, a round or the jump of a late start,
// so it stands there before any command sends it in. A run that plays none, such as the close of a
// menu or a change of the scenery, leaves it due. Those that show before the entry is planned stand
// in the entry's own party.
import type { Protocol } from '@pkmn/protocol'

import type { LiveNumbers } from '../../gen5/backend/live-party.ts'
import { randomStart } from '../../gen5/backend/live-random.ts'
import { type LiveStart, liveStart } from '../../gen5/backend/live-replay.ts'
import type { FoeJoin } from '../../gen5/foe-join.ts'
import { randomGame } from '../../live/random-formats.ts'
import { formatOfRoom } from '../../live/relay.ts'
import type { BattleScript } from '../../script/events.ts'

/** The start of the battle in `room` from its script and the player's first request for a move: from
 * Team Preview, or with placeholders in a random format that Black 2 plays and whose battle has none
 * (a custom rule can give it one, and the room keeps the format's ID). Throws by name as both do, on
 * another battle without Team Preview too. */
export function startIn(
  room: string,
  script: BattleScript,
  request: Protocol.MoveRequest,
  numbers: LiveNumbers,
): LiveStart {
  const isRandom = script.preview === undefined && randomGame(formatOfRoom(room)) === 'black2'
  return (isRandom ? randomStart : liveStart)(script, request, numbers, room)
}

export class LiveJoins {
  private due: readonly FoeJoin[] = []

  /** `joins` came with a build of the battle. */
  add(joins: readonly FoeJoin[]): void {
    this.due = [...this.due, ...joins]
  }

  /** The entry is planned on the latest build, whose party holds every foe shown so far. */
  entered(): void {
    this.due = []
  }

  /** The foes that no run wrote yet; they count as written from here on. */
  take(): readonly FoeJoin[] {
    const { due } = this
    this.due = []
    return due
  }
}
