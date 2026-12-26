// The battle as live play on the Gen 5 page follows it (#177): the server's messages kept as a
// running battle, the start fixed once the battle is ready, and the Gen 5 replay built again
// whenever the log changed (W8-38). The log goes into each build by the real names of the player's
// own side (../../live/truth.ts, #199): where it leaves more than one answer to who came in, the
// build waits for the request that follows it, or for the battle's end. The blocks a build adds
// wait until a round takes them; a played or waiting block that a later build changes throws by
// name (newBlocks).
import type { Protocol } from '@pkmn/protocol'

import {
  buildLiveReplay,
  type LiveStart,
  liveStart,
  newBlocks,
} from '../../gen5/backend/live-replay.ts'
import { unshownFoes } from '../../gen5/backend/live-party.ts'
import type { Gen5Block, Gen5Replay, ReplayNumbers } from '../../gen5/backend/replay.ts'
import { withOwnMoves } from '../../gen5/backend/own-moves.ts'
import { setupOf } from '../../gen5/backend/slots.ts'
import { choiceLocks, lastSelected } from '../../gen5/live-locks.ts'
import { type Front, frontsOf } from '../../gen5/live-moves.ts'
import { forcedPlaces, liveReady, nearParty, type NearSide } from '../../gen5/live-round.ts'
import { fillPositions } from '../../gen5/menu.ts'
import { hasEnded, type LiveBattle, NO_BATTLE, receive } from '../../live/battle.ts'
import type { NotShownRow } from '../not-shown-list.ts'
import type { ServerCommand } from '../../gen5/server-cmd.ts'
import { liveRows } from './live-rows.ts'
import { trueLog } from '../../live/true-log.ts'
import { type Truth, truthAfter, truthOf } from '../../live/truth.ts'
import { buildBattleScript } from '../../script/build.ts'
import type { BattleScript } from '../../script/events.ts'

export class LiveFollow {
  battle: LiveBattle = NO_BATTLE
  /** How many times the page built the battle. */
  builds = 0
  /** The replay of the latest build, once the start is fixed. */
  replay: Gen5Replay | undefined
  private room = ''
  /** Team Preview's request, which lists each Pokémon's own moves (own-moves.ts). */
  private preview: Protocol.Request | undefined
  /** Both parties and their order, fixed once the battle is ready. */
  start: LiveStart | undefined
  private script: BattleScript | undefined
  private truth: Truth | undefined
  /** The log of the latest build. */
  private built = ''
  private played: Gen5Block[] = []
  private pending: Gen5Block[] = []
  private readonly locks = choiceLocks()

  /** Keeps one message of the server. */
  receive(room: string, text: string): void {
    this.room = room
    this.keep(receive(this.battle, text))
  }

  /** Takes the battle a reloaded Showdown tab sent again in place of the one kept. Who came in so
   * far stays settled. */
  rejoin(room: string, battle: LiveBattle): void {
    this.room = room
    this.keep(battle)
  }

  private keep(battle: LiveBattle): void {
    this.battle = battle
    if (battle.request?.requestType === 'team') this.preview = battle.request
  }

  /** Fixes the start once the battle is ready, then builds again whenever the log changed and it
   * or the request says who came in. Throws by name as the truth and the backend do. */
  follow(numbers: ReplayNumbers): void {
    const { battle } = this
    if (this.truth === undefined && !liveReady(battle)) return
    const truth = this.truth === undefined ? truthOf(battle) : truthAfter(this.truth, battle)
    if (truth === undefined) return
    this.truth = truth
    if (battle.log !== this.built) this.build(truth, numbers)
  }

  private build(truth: Truth, numbers: ReplayNumbers): void {
    const { log, player, request } = this.battle
    const { log: named, poses } = trueLog(truth, log)
    const script = buildBattleScript(named, player)
    if (request?.requestType === 'move') {
      this.start ??= liveStart(script, withOwnMoves(request, this.preview), numbers, this.room)
    }
    if (this.start === undefined) return
    this.builds += 1
    this.built = log
    this.replay = buildLiveReplay(script, numbers, this.start, poses)
    this.script = script
    this.pending.push(...newBlocks([...this.played, ...this.pending], this.replay.blocks))
  }

  /** The blocks no round took yet; they count as played from here on. */
  take(): Gen5Block[] {
    const blocks = this.pending
    this.played.push(...blocks)
    this.locks.sent(blocks.flatMap(({ commands }) => commands))
    this.pending = []
    return blocks
  }

  /** The player's party in the game's order now, by base species and start slot. */
  near(): ReturnType<typeof nearParty> {
    const { script, start } = this
    if (script === undefined || start === undefined) throw new Error('the battle has no start yet')
    return nearParty(script, start)
  }

  /** Whether the battle is a single or a double. */
  style(): Gen5Replay['style'] {
    return this.replay?.style ?? 'single'
  }

  /** The player's side as `liveAnswer` reads it. */
  side({ battle }: Pick<ReplayNumbers, 'battle'>): NearSide {
    const { species: held, lockBars } = this.near()
    return { held, lockBars, setup: setupOf(battle, this.style() === 'double') }
  }

  /** The battle positions that a party list for `request` fills. */
  fill(numbers: Pick<ReplayNumbers, 'battle'>, request: Protocol.Request | undefined): number[] {
    return request ? fillPositions(this.side(numbers).setup, forcedPlaces(request)) : []
  }

  /** The player's Pokémon in place now with the moves its party holds, the left one first. */
  fronts({ battle }: Pick<ReplayNumbers, 'battle'>): Front[] {
    const { start } = this
    if (start === undefined) return []
    return frontsOf(battle, start, this.near().slots, this.style() === 'double')
  }

  /** The commands for the Choice locks of the menu that `request` opens. */
  lockCommands(
    numbers: Pick<ReplayNumbers, 'battle' | 'effects'>,
    request: Protocol.Request | undefined,
  ): ServerCommand[] {
    const { script } = this
    if (script === undefined || this.start === undefined) return []
    const { order } = this.near()
    const fronts = this.fronts(numbers).map(({ monId }, place) => ({
      monId,
      last: lastSelected(script.events, order[place] ?? NaN),
    }))
    return this.locks.before(numbers, request, fronts)
  }

  /** The list's rows of the latest build, in the log's own text (live-rows.ts). */
  rows(): readonly NotShownRow[] {
    return this.replay === undefined ? [] : liveRows(this.replay, this.built)
  }

  /** The rows once the battle ended, with the sets of the foe's that never showed. */
  endRows(): readonly NotShownRow[] {
    const { replay, script, start, built } = this
    if (replay === undefined || script === undefined || start === undefined) return []
    return liveRows(replay, built, unshownFoes(script, start.teams))
  }

  /** The first log line, from 0, of the blocks no round took yet. */
  waits(): number {
    return Math.min(...this.pending.flatMap(({ lines }) => lines))
  }

  /** Whether the log holds the battle's end and every block went into a round. */
  ended(): boolean {
    return this.pending.length === 0 && hasEnded(this.battle.log)
  }
}
