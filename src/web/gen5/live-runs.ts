// The runs of live play once Black 2 stands in the battle (live-player.ts): the hold at the first
// menu, a round of new blocks with the menu that the request asks for, the same menu again after a
// pick with no answer, and the close of a menu. The place where the page writes and the client's
// actions are read here, from the game's memory.
import type { Protocol } from '@pkmn/protocol'

import type { Bw2Numbers } from '../../gen5/bw2-numbers.ts'
import { firstPresses } from '../../gen5/live-first.ts'
import { menuMoves } from '../../gen5/live-moves.ts'
import { closeRun, firstCloseRun, holdRun, roundRun } from '../../gen5/live-plan.ts'
import { menuOf } from '../../gen5/live-round.ts'
import { answerAt, readPicks } from '../../gen5/menu.ts'
import { playerAdapter } from '../../gen5/replay-run.ts'
import { boxed, type LiveDeps } from './live-deps.ts'
import type { LiveFollow } from './live-follow.ts'
import { LiveMons } from './live-mons.ts'
import type { Running } from './live-progress.ts'

export class LiveRuns {
  /** The player's adapter, once the entry ended. */
  adapter = 0
  private actions: number | undefined
  private readonly mons: LiveMons
  private readonly battle: LiveFollow
  private readonly deps: Pick<LiveDeps, 'read' | 'mainRam' | 'words'>

  constructor(battle: LiveFollow, deps: Pick<LiveDeps, 'read' | 'mainRam' | 'words'>) {
    this.battle = battle
    this.deps = deps
    this.mons = new LiveMons(deps.read, deps.mainRam)
  }

  /** The hold once `entry` ended, at the first menu of the request and log it began with; `closes`
   * has the page close that menu by keys at once. */
  hold(numbers: Bw2Numbers, entry: Running, closes: boolean): Running {
    this.adapter = playerAdapter(numbers, (address) => this.deps.read(address, 4))
    const { request, log, copies = [] } = entry
    const moves = this.mons.writes(numbers, copies)
    if (!closes) {
      return { kind: 'round', plan: holdRun(numbers, this.adapter, { moves }), request, log }
    }
    const closed = { moves, movedOn: this.battle.style(), first: firstPresses(request) }
    const plan = holdRun(numbers, this.adapter, closed)
    return { kind: 'close', plan, log: this.battle.battle.log }
  }

  /** The close of the open menu of `request`: the first one by keys. */
  close(numbers: Bw2Numbers, request: Protocol.Request | undefined): Running {
    const { adapter, actions } = this
    const plan =
      actions === undefined
        ? firstCloseRun(numbers, adapter, this.battle.style(), firstPresses(request))
        : closeRun(numbers, adapter, actions)
    return { kind: 'close', plan, log: this.battle.battle.log }
  }

  /** The line `print`, the new blocks, then the menu the open request asks for, unless it is
   * `answered`; undefined when there is none of them. */
  round(
    numbers: Bw2Numbers,
    print: string | undefined,
    answered: number | undefined,
  ): Running | undefined {
    const { request, log } = this.battle.battle
    const menu = request?.rqid === answered ? undefined : request && menuOf(request)
    const blocks = this.battle.take()
    if (blocks.length === 0 && menu === undefined && print === undefined) return undefined
    const { pp, copies } = menuMoves(menu && request, this.battle.fronts(numbers))
    const moves = this.mons.writes(numbers, copies)
    const locks = this.battle.lockCommands(numbers, menu && request)
    const fill = this.battle.fill(numbers, request)
    const round = { print: boxed(print, this.deps.words), blocks, locks, pp, moves, menu, fill }
    const plan = roundRun(numbers, this.adapter, round)
    return { kind: 'round', plan, blocks, request: menu && request, log }
  }

  /** The menu of `request` again, after the line `print`. */
  again(numbers: Bw2Numbers, request: Protocol.Request, print: string): Running {
    const fill = this.battle.fill(numbers, request)
    const round = { print, blocks: [], menu: menuOf(request), fill }
    const plan = roundRun(numbers, this.adapter, round)
    return { kind: 'round', plan, request, log: this.battle.battle.log }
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
