// How live play brings Black 2 to a battle that is past turn 1 when the page comes to it, as after a
// reload of the Showdown tab (#260). The entry leads to the battle's first menu as in any battle.
// The page closes that menu, then the game's own skip takes it to the newest turn
// (../../gen5/jump-run.ts), and the turns that come meanwhile play in sight. A cover with the turn
// lies over the game until it stands there. The same goes for a
// battle that the page heard from its start and whose game file came turns later. In a battle that
// stands at turn 1 when the game starts, the cover hides the boot alone.
import type { Bw2Numbers } from '../../gen5/bw2-numbers.ts'
import { PARK } from '../../gen5/direct-takeover.ts'
import { arriveRun, nearClientAt } from '../../gen5/jump-run.ts'
import { goingText } from '../turn-lines.ts'
import type { LiveDeps } from './live-deps.ts'
import type { LiveFollow } from './live-follow.ts'
import type { Running } from './live-progress.ts'
import { CATCHING_UP, LIVE_PLAYING, STARTS } from './live-words.ts'

type CatchUpDeps = Pick<LiveDeps, 'cover' | 'say' | 'mainRam'> & {
  hook: Pick<LiveDeps['hook'], 'onMark'>
}

export class LiveCatchUp {
  /** The turn the game goes to, until it stands there. */
  going: number | undefined
  /** The near client, from the first menu until the skip starts. */
  private client: number | undefined
  /** True from the skip's start on: a newer turn plays in sight. */
  private skips = false
  private readonly battle: LiveFollow
  private readonly deps: CatchUpDeps

  constructor(battle: LiveFollow, deps: CatchUpDeps) {
    this.battle = battle
    this.deps = deps
    deps.hook.onMark((name) => {
      if (name === PARK && this.going === undefined) deps.cover.lift()
    })
  }

  /** The entry is queued, and the emulator starts. */
  entered(): void {
    const turn = this.battle.turn()
    if (turn <= 1) {
      this.deps.cover.blank(STARTS)
      return
    }
    this.going = turn
    this.deps.cover.blank(goingText(turn))
    this.deps.say(CATCHING_UP)
  }

  /** The battle has news: a turn that begins before the skip is the one to go to. */
  moved(): void {
    const turn = this.battle.turn()
    if (this.going === undefined || this.skips || turn <= this.going) return
    this.going = turn
    this.deps.cover.blank(goingText(turn))
  }

  /** The entry ended at the first menu: only there does the server lead to the client. */
  held(numbers: Bw2Numbers): void {
    if (this.going === undefined) return
    this.client = nearClientAt(this.deps.mainRam(), numbers, this.battle.style())
  }

  /** The run to the newest turn, once the first menu closed; undefined where there is none to go
   * to. */
  run(numbers: Bw2Numbers, adapter: number): Running | undefined {
    const { client, battle } = this
    if (client === undefined) return undefined
    this.client = undefined
    this.skips = true
    const plan = arriveRun(numbers, battle.skip(numbers), { adapter, client })
    return { kind: 'catch-up', plan, log: battle.battle.log }
  }

  /** The game stands at the turn. */
  arrived(): void {
    this.going = undefined
    this.deps.cover.lift()
    this.deps.say(LIVE_PLAYING)
  }

  /** The play stopped: the game shows as it stands. */
  stop(): void {
    this.going = undefined
    this.client = undefined
    this.deps.cover.lift()
  }
}
