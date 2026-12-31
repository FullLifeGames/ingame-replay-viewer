// The battle as live play on the Gen 5 page follows it (#177): the server's messages kept as a
// running battle, the start fixed once the battle is ready, and the Gen 5 replay built again
// whenever the log changed (W8-38). The log goes into each build by the real names of the player's
// own side (../../live/truth.ts, #199): where it leaves more than one answer to who came in, the
// build waits for the request that follows it, or for the battle's end. The blocks a build adds
// wait until a round takes them; a played or waiting block that a later build changes throws by
// name (newBlocks). A battle that is past its first request for a move when it comes, as after a
// reload of the Showdown tab, starts from that request all the same (#260): the one the page kept,
// else the one the log gives back (../../live/first-request.ts). In a Random Battle the foe's party
// grows with the log (#269): a foe that shows takes its slot in the start and is due to join
// (live-joins.ts).
import type { Protocol } from '@pkmn/protocol'

import { buildLiveReplay, type LiveStart, newBlocks } from '../../gen5/backend/live-replay.ts'
import { blockTurns, lastTurnOf } from '../../gen5/backend/block-turns.ts'
import { type Jump, jumpTo } from '../../gen5/backend/jump.ts'
import { foeJoins, meetFoes, wholeNear } from '../../gen5/backend/live-random.ts'
import { unshownFoes } from '../../gen5/backend/live-party.ts'
import type { Gen5Block, Gen5Replay, ReplayNumbers } from '../../gen5/backend/replay.ts'
import { withOwnMoves } from '../../gen5/backend/own-moves.ts'
import { setupOf } from '../../gen5/backend/slots.ts'
import { clientBars } from '../../gen5/backend/menu-bars.ts'
import {
  choiceLocks,
  copiedMoves,
  dryMoves,
  lockingMoves,
  selectedMoves,
} from '../../gen5/live-locks.ts'
import { type CopiedMoves, type Front, frontsOf, menuMoves } from '../../gen5/live-moves.ts'
import { forcedPlaces, liveReady, nearParty, type NearSide } from '../../gen5/live-round.ts'
import { fillPositions } from '../../gen5/menu.ts'
import { firstBattle, isLate } from '../../live/first-request.ts'
import { type FirstKept, keepFirst } from '../live/first-kept.ts'
import { hasEnded, type LiveBattle, NO_BATTLE, receive } from '../../live/battle.ts'
import type { NotShownRow } from '../not-shown-list.ts'
import type { ServerCommand } from '../../gen5/server-cmd.ts'
import { LiveJoins, startIn } from './live-joins.ts'
import { liveRows } from './live-rows.ts'
import { trueLog } from '../../live/true-log.ts'
import { lateTruth, type Truth, truthAfter, truthOf } from '../../live/truth.ts'
import { buildBattleScript } from '../../script/build.ts'
import type { BattleScript } from '../../script/events.ts'

/** The battle at its first menu, which the direct entry leads to: the request, the log so far and
 * the moves that the Pokémon in place had copied by then (#241). */
export interface FirstMenu {
  readonly request: Protocol.MoveRequest
  readonly log: string
  readonly copies: readonly CopiedMoves[]
}

export class LiveFollow {
  battle: LiveBattle = NO_BATTLE
  /** How many times the page built the battle. */
  builds = 0
  /** The replay of the latest build, once the start is fixed. */
  replay: Gen5Replay | undefined
  private room = ''
  /** Team Preview's request, which lists each Pokémon's own moves (own-moves.ts). */
  private preview: Protocol.Request | undefined
  /** Both parties and their order, fixed once the battle is ready, but for the placeholders of a
   * Random Battle, which each new foe takes the next of. */
  start: LiveStart | undefined
  /** The battle at its first menu, once the start is fixed. */
  first: FirstMenu | undefined
  /** The foes that no run wrote into the game yet. */
  readonly joins = new LiveJoins()
  private script: BattleScript | undefined
  private truth: Truth | undefined
  /** Whether the truth still stands at the first request of a battle that went on since. */
  private late = false
  /** The log of the latest build. */
  private built = ''
  private played: Gen5Block[] = []
  private pending: Gen5Block[] = []
  private readonly locks = choiceLocks()
  private readonly kept: FirstKept | undefined

  /** `kept` holds the first requests over a reload of the tab. */
  constructor(kept?: FirstKept) {
    this.kept = kept
  }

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
    if (this.kept) keepFirst(this.kept, this.room, battle)
  }

  /** Fixes the start once the battle is ready, then builds again whenever the log changed and it
   * or the request says who came in. Throws by name as the truth, the first request and the backend
   * do. */
  follow(numbers: ReplayNumbers): void {
    if (this.first === undefined) this.begin(numbers)
    if (this.truth === undefined) return
    const { battle } = this
    const truth = (this.late ? lateTruth : truthAfter)(this.truth, battle)
    if (truth === undefined) return
    this.truth = truth
    this.late = false
    if (battle.log !== this.built) this.build(truth, battle, numbers)
  }

  /** The battle at its first request for a move, once it had one. A late battle waits for a request
   * of any kind, which lists the party. */
  private firstOf(): LiveBattle | undefined {
    const { battle, room } = this
    if (!isLate(battle)) return liveReady(battle) ? battle : undefined
    if (battle.player === undefined || battle.request?.side === undefined) return undefined
    const { preview, first } = this.kept?.read(room) ?? {}
    this.preview ??= preview
    return firstBattle(battle, first)
  }

  /** Fixes the start from the battle's first request. */
  private begin(numbers: ReplayNumbers): void {
    const first = this.firstOf()
    if (first?.request?.requestType !== 'move') return
    const { log, request } = first
    const truth = truthOf(first)
    this.build(truth, first, numbers)
    this.truth = truth
    this.late = isLate(this.battle)
    this.first = { request, log, copies: menuMoves(request, this.fronts(numbers, request)).copies }
  }

  private build(truth: Truth, { log, player, request }: LiveBattle, numbers: ReplayNumbers): void {
    const { log: named, poses } = trueLog(truth, log)
    const script = wholeNear(buildBattleScript(named, player), truth.members)
    if (request?.requestType === 'move') {
      const own = withOwnMoves(request, this.preview, log)
      this.start ??= startIn(this.room, script, own, numbers)
    }
    if (this.start === undefined) return
    const { start, slots } = meetFoes(script, this.start, numbers)
    this.start = start
    this.builds += 1
    this.built = log
    this.replay = buildLiveReplay(script, numbers, start, poses)
    this.script = script
    this.joins.add(foeJoins(start, this.replay, slots))
    this.pending.push(...newBlocks([...this.played, ...this.pending], this.replay.blocks))
  }

  /** The turn the latest build stands at. */
  turn(): number {
    return this.script === undefined ? 0 : lastTurnOf(this.script)
  }

  /** The jump to the start of the newest turn, from the state at turn 1's start (#260). The blocks
   * before that turn count as played from here on. */
  skip(numbers: ReplayNumbers): Jump {
    const { replay, script } = this
    if (replay === undefined || script === undefined) throw new Error('the battle has no start yet')
    const turn = this.turn()
    const turns = blockTurns(script, replay.blocks)
    const jump = jumpTo(replay, { turns, turn, last: turn }, numbers)
    this.count(this.pending.splice(0, jump.from - this.played.length))
    return jump
  }

  private count(blocks: readonly Gen5Block[]): void {
    this.played.push(...blocks)
    this.locks.sent(blocks.flatMap(({ commands }) => commands))
  }

  /** Whether every block that the page built went into a round. */
  get settled(): boolean {
    return this.pending.length === 0
  }

  /** The blocks no round took yet; they count as played from here on. */
  take(): Gen5Block[] {
    const blocks = this.pending
    this.count(blocks)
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

  /** The player's Pokémon in place now with the moves its party holds, the left one first;
   * `request` says what each holds. */
  fronts(
    { battle }: Pick<ReplayNumbers, 'battle'>,
    request: Protocol.Request | undefined = this.battle.request,
  ): Front[] {
    const { script, start } = this
    if (script === undefined || start === undefined) return []
    const { slots, order } = this.near()
    return frontsOf(battle, start, slots, this.style() === 'double').map((front, place) => {
      const index = order[place] ?? NaN
      const holder = request?.side?.pokemon[place]
      const dry = holder && dryMoves(script, index, holder)
      return { ...front, dry, copied: copiedMoves(script.events, index) }
    })
  }

  /** The commands for the Choice locks of the menu that `request` opens. */
  lockCommands(
    numbers: Pick<ReplayNumbers, 'battle' | 'effects'>,
    request: Protocol.Request | undefined,
  ): ServerCommand[] {
    const { script } = this
    if (script === undefined || this.start === undefined) return []
    const { order } = this.near()
    const fronts = this.fronts(numbers, request).map(({ monId }, place) => {
      const index = order[place] ?? NaN
      return {
        monId,
        selected: selectedMoves(script.events, index),
        worked: lockingMoves(script.events, index),
        bars: clientBars(script, { side: 'near', index }),
      }
    })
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
