// The runs of live play once Black 2 stands in the battle (live-player.ts): the hold at the first
// menu, a round of new blocks with the menu that the request asks for, the same menu again after a
// pick with no answer, and the close of a menu. The place where the page writes and the client's
// actions are read here, from the game's memory: at the first menu from the client, later from each
// answer.
import type { Protocol } from '@pkmn/protocol'

import type { Bw2Numbers } from '../../gen5/bw2-numbers.ts'
import { menuActions } from '../../gen5/jump-run.ts'
import { menuMoves } from '../../gen5/live-moves.ts'
import { closeRun, holdRun, joinedRun, roundRun, sceneryRun } from '../../gen5/live-plan.ts'
import { menuOf } from '../../gen5/live-round.ts'
import { answerAt, readPicks } from '../../gen5/menu.ts'
import { playerAdapter } from '../../gen5/replay-run.ts'
import { scenerySteps } from '../../gen5/scenery.ts'
import { boxed, type LiveDeps } from './live-deps.ts'
import type { DiscChoice } from './disc-option.ts'
import type { LiveFollow } from './live-follow.ts'
import type { Files } from './live-load.ts'
import { LiveMons } from './live-mons.ts'
import type { Running } from './live-progress.ts'
import type { SceneryDue } from './live-scenery.ts'

/** The near client at the battle's first menu, and whether the page closes that menu at once. */
interface AtFirstMenu {
  client: number
  closes: boolean
}

export class LiveRuns {
  /** The player's adapter, once the entry ended. */
  adapter = 0
  /** The client's actions, once the entry ended. */
  private actions = 0
  /** The near client, once the entry ended. */
  private client = 0
  private readonly mons: LiveMons
  private readonly battle: LiveFollow
  private readonly deps: Pick<LiveDeps, 'read' | 'mainRam' | 'words'>

  constructor(battle: LiveFollow, deps: Pick<LiveDeps, 'read' | 'mainRam' | 'words'>) {
    this.battle = battle
    this.deps = deps
    this.mons = new LiveMons(deps.read, deps.mainRam)
  }

  /** The hold once `entry` ended, at the first menu of the request and log it began with, whose
   * actions `client` points at; `closes` has the page close that menu at once. */
  hold(numbers: Bw2Numbers, entry: Running, { client, closes }: AtFirstMenu): Running {
    const read32 = (address: number) => this.deps.read(address, 4)
    this.client = client
    this.adapter = playerAdapter(numbers, read32)
    this.actions = menuActions(numbers, client, read32)
    const { request, log, copies = [] } = entry
    const moves = this.mons.writes(numbers, copies)
    if (!closes) {
      return { kind: 'round', plan: holdRun(numbers, this.adapter, { moves }), request, log }
    }
    const plan = holdRun(numbers, this.adapter, { moves, close: this.actions })
    return { kind: 'close', plan, log: this.battle.battle.log }
  }

  /** The close of the open menu. */
  close(numbers: Bw2Numbers): Running {
    const plan = closeRun(numbers, this.adapter, this.actions)
    return { kind: 'close', plan, log: this.battle.battle.log }
  }

  /** The menu that the open request asks for, unless it is `answered`. */
  private menu(answered: number | undefined) {
    const { request } = this.battle.battle
    return request === undefined || request.rqid === answered ? undefined : menuOf(request)
  }

  /** Whether a round is due: the line `print`, new blocks or a menu. */
  due(print: string | undefined, answered: number | undefined): boolean {
    return print !== undefined || !this.battle.settled || this.menu(answered) !== undefined
  }

  /** The line `print`, the new blocks, then the menu the open request asks for, unless it is
   * `answered`; undefined when there is none of them. */
  round(
    numbers: Bw2Numbers,
    print: string | undefined,
    answered: number | undefined,
  ): Running | undefined {
    if (!this.due(print, answered)) return undefined
    const { request, log } = this.battle.battle
    const menu = this.menu(answered)
    const blocks = this.battle.take()
    const { pp, copies } = menuMoves(menu && request, this.battle.fronts(numbers))
    const moves = this.mons.writes(numbers, copies)
    const locks = this.battle.lockCommands(numbers, menu && request)
    const fill = this.battle.fill(numbers, request)
    const round = { print: boxed(print, this.deps.words), blocks, locks, pp, moves, menu, fill }
    const plan = roundRun(numbers, this.adapter, round)
    return { kind: 'round', plan, blocks, request: menu && request, log }
  }

  /** `running`, a run that plays blocks, behind the writes of the foes that are due to join. */
  joined(numbers: Bw2Numbers, running: Running): Running {
    const writes = this.mons.joins(numbers, this.battle.joins.take())
    return { ...running, plan: joinedRun(running.plan, writes) }
  }

  /** The menu of `request` again, after the line `print`. */
  again(numbers: Bw2Numbers, request: Protocol.Request, print: string): Running {
    const fill = this.battle.fill(numbers, request)
    const round = { print, blocks: [], menu: menuOf(request), fill }
    const plan = roundRun(numbers, this.adapter, round)
    return { kind: 'round', plan, request, log: this.battle.battle.log }
  }

  /** The change of the scenery that is `due`: at an open menu, which then waits for its pick as
   * before, else with the client idle. */
  scenery({ numbers, routine }: Files, due: SceneryDue, disc: DiscChoice): Running {
    const { open, ...look } = due
    const [style, client, adapter] = [this.battle.style(), this.client, this.adapter]
    const change = { adapter, client, style, disc, ...look }
    const steps = scenerySteps(numbers, routine.scenery, change)
    const plan = sceneryRun(numbers, adapter, steps, open !== undefined)
    if (open) return { kind: 'scenery', plan, request: open.request, log: open.log }
    const { log } = this.battle.battle
    return { kind: 'scenery', plan, log, quiet: this.battle.settled }
  }

  /** A menu closed: the client's actions stand where its answer points. */
  answered(numbers: Bw2Numbers): void {
    this.actions = answerAt(numbers, this.adapter, this.deps.read) ?? this.actions
  }

  /** What the player picked at the menu that closed. */
  picks(numbers: Bw2Numbers): ReturnType<typeof readPicks> {
    return readPicks(numbers, this.adapter, this.deps.read)
  }
}
