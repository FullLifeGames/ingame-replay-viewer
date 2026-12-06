// The battle as live play on the Gen 5 page follows it (#177): the server's messages kept as a
// running battle, the start fixed once the battle is ready, and the Gen 5 replay built again
// whenever the log changed (W8-38). The blocks a build adds wait until a round takes them; a
// played or waiting block that a later build changes throws by name (newBlocks).
import {
  buildLiveReplay,
  type LiveStart,
  liveStart,
  newBlocks,
} from '../../gen5/backend/live-replay.ts'
import type { Gen5Block, Gen5Replay, ReplayNumbers } from '../../gen5/backend/replay.ts'
import { clientOf, monIdOf } from '../../gen5/backend/slots.ts'
import type { Bw2Numbers } from '../../gen5/bw2-numbers.ts'
import { liveReady, nearParty } from '../../gen5/live-round.ts'
import { type LiveBattle, NO_BATTLE, receive } from '../../live/battle.ts'
import { buildBattleScript } from '../../script/build.ts'
import type { BattleScript } from '../../script/events.ts'

/** A battle that ended holds a `win` or a `tie` line. */
const ENDED = /(?:^|\n)\|(?:win|tie)\|/

export class LiveFollow {
  battle: LiveBattle = NO_BATTLE
  /** How many times the page built the battle. */
  builds = 0
  /** The replay of the latest build, once the start is fixed. */
  replay: Gen5Replay | undefined
  private room = ''
  private start: LiveStart | undefined
  private script: BattleScript | undefined
  private played: Gen5Block[] = []
  private pending: Gen5Block[] = []

  /** Keeps one message of the server and gives the battle before it. */
  receive(room: string, text: string): LiveBattle {
    const before = this.battle
    this.room = room
    this.battle = receive(before, text)
    return before
  }

  /** Takes the battle a reloaded Showdown tab sent again in place of the one kept, and gives the
   * battle before it. */
  rejoin(room: string, battle: LiveBattle): LiveBattle {
    const before = this.battle
    this.room = room
    this.battle = battle
    return before
  }

  /** Fixes the start once the battle is ready, then builds again whenever the log changed since
   * `before`. Throws by name as the backend does. */
  follow(before: LiveBattle, numbers: ReplayNumbers): void {
    const { battle } = this
    if (this.start !== undefined) {
      if (battle.log !== before.log) this.build(numbers)
      return
    }
    if (!liveReady(battle) || battle.request?.requestType !== 'move') return
    const script = buildBattleScript(battle.log, battle.player)
    this.start = liveStart(script, battle.request, numbers.font.chars, this.room)
    this.build(numbers)
  }

  private build(numbers: ReplayNumbers): void {
    if (this.start === undefined) return
    this.builds += 1
    const script = buildBattleScript(this.battle.log, this.battle.player)
    this.replay = buildLiveReplay(script, numbers, this.start)
    this.script = script
    this.pending.push(...newBlocks([...this.played, ...this.pending], this.replay.blocks))
  }

  /** The blocks no round took yet; they count as played from here on. */
  take(): Gen5Block[] {
    const blocks = this.pending
    this.played.push(...blocks)
    this.pending = []
    return blocks
  }

  /** The player's party in the game's order now, by base species and start slot. */
  near(): ReturnType<typeof nearParty> {
    const { script, start } = this
    if (script === undefined || start === undefined) throw new Error('the battle has no start yet')
    return nearParty(script, start)
  }

  /** The mon ID of the player's front Pokémon now. */
  frontMonId({ battle }: Pick<Bw2Numbers, 'battle'>): number {
    const slot = this.near().slots[0] ?? 0
    return monIdOf(battle.monIds, clientOf(battle.single, 'near'), slot)
  }

  /** Whether the log holds the battle's end and every block went into a round. */
  ended(): boolean {
    return this.pending.length === 0 && ENDED.test(this.battle.log)
  }
}
