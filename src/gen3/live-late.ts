// The live stream of a battle that is past turn 1 when Emerald starts (#260), as after a reload of
// the Showdown tab: the start at the battle's first request, then the catch-up of a jump
// (jump/catch-up.ts) to the newest turn, then that turn's lines so far and its menu. The game plays
// the catch-up out of sight. The parts after it are those of a game that played along (live.ts).
//
// It differs from a replay's jump in what it does not know, since the rest of the battle has not
// been played: any Pokémon may enter again, and any disguise may end. The party list shows the HP
// of the benched ones too, so each gets its own. A foe that the start's table does not hold comes by
// its MON right behind the intro, since nothing may enter from its slot before that.
import type { Protocol } from '@pkmn/protocol'

import { catchUp } from './jump/catch-up'
import type { BattleState } from './jump/battle-state'
import { readState } from './jump/state'
import { anythingAhead, SIDES } from './jump/visits'
import { grow, type LivePart, type LiveStream } from './live'
import { takeFormesBack } from './live-bench'
import type { PosedScript } from './live-script'
import { rowsOf } from './live-slots'
import type { Instruction, Stream } from './stream/instructions'

/** The first part of a battle past turn 1. */
export interface LatePart extends LivePart {
  /** How many instructions the game plays out of sight; 0 where the battle stands at turn 1. */
  readonly opening: number
  /** The turn it stands at then. */
  readonly turn: number
}

/** The newest turn of `instructions`, and its TURN's index. */
function newestTurn(instructions: readonly Instruction[]): { at: number; turn: number } {
  const at = instructions.findLastIndex(({ op }) => op === 'turn')
  const found = instructions[at]
  return { at, turn: found?.op === 'turn' ? found.number : 0 }
}

/** The HP of each party slot that `wanted` holds and `held` does not. */
const benchHp = (wanted: BattleState, held: BattleState): Instruction[] =>
  SIDES.flatMap((side) =>
    wanted.parties[side].flatMap((mon, slot): Instruction[] => {
      const now = held.parties[side][slot]
      if (!mon || !now || (now.hp === mon.hp && now.maxHp === mon.maxHp)) return []
      return [{ op: 'maxHp', side, slot, maxHp: mon.maxHp, hp: mon.hp }]
    }),
  )

/** `played` with a catch-up in place of what comes before its newest turn, for the state there as
 * `settle` leaves it. */
function opened(
  { parties }: Pick<Stream, 'parties'>,
  played: readonly Instruction[],
  settle: (state: BattleState) => void,
): readonly Instruction[] {
  const { at, turn } = newestTurn(played)
  if (turn <= 1) return played
  const state = readState({ parties, instructions: played }, at)
  settle(state)
  const [intro, ...rest] = catchUp(state, anythingAhead(state))
  const mons = played.slice(0, at).filter(({ op }) => op === 'mon')
  const opening = [...(intro === undefined ? [] : [intro]), ...mons, ...rest]
  const held = readState({ parties, instructions: opening }, opening.length)
  return [...opening, ...benchHp(state, held), ...played.slice(at)]
}

/**
 * The first part of a battle that went on past its first request, for its log `script` and the open
 * `request`, with `begun` the stream at that first request. Nothing while no request is open and the
 * battle has no result, as `nextPart`. A request that says to wait ends it with PART_END.
 */
export function lateLive(
  begun: LiveStream,
  script: PosedScript,
  request: Protocol.Request | undefined,
): LatePart | undefined {
  // The game never gets the first request's own part.
  const whole = begun.whole.filter(({ op }) => op !== 'choose')
  const settle = (state: BattleState) => {
    if (request) takeFormesBack(state, request, rowsOf(begun.start, script).order)
  }
  const part = grow({ ...begun, whole, bytes: new Uint8Array() }, script, request, {
    opened: (played) => opened(begun.start.tables, played, settle),
  })
  if (part === undefined) return undefined
  const { at, turn } = newestTurn(part.stream.whole)
  return { ...part, turn, opening: turn > 1 ? at : 0 }
}
