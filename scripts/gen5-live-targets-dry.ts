// The dry mode of the live run of the targets (#230, `--targets`): the battle of
// gen5-live-targets-battle.ts played in @pkmn/sim without the emulator. At each menu it keeps what
// Black 2's menu holds after the page's commands and writes (menu-testing.ts) beside Showdown's
// request, and at the end the ability each pop-up of a foe holds in the client
// (jump-client-testing.ts). The specs load it; the live run does not.
import { ClientModel } from '../src/gen5/backend/jump-client-testing.ts'
import { buildLiveReplay } from '../src/gen5/backend/live-replay.ts'
import { nameOfNumber } from '../src/gen5/backend/names.ts'
import type { ReplayNumbers } from '../src/gen5/backend/replay.ts'
import { clientOf, monIdOf } from '../src/gen5/backend/slots.ts'
import { buildBattleScript } from '../src/script/build.ts'
import { FollowedMenu } from '../src/web/gen5/live-copies-testing.ts'
import { LiveFollow } from '../src/web/gen5/live-follow.ts'
import type { HeldMove } from './gen5-live-page.ts'
import type { TargetsAct, TargetsScene } from './gen5-live-targets-acts.ts'
import { LIVE_ROOM, TargetsRun } from './gen5-live-targets-battle.ts'
import { menuScenes } from './gen5-live-targets-verdict.ts'
import { clientsMiss } from './gen5-live-transform-verdict.ts'

/** A menu of the run: the Mew's moves as `Splash 64/64`, and whether each Pokémon in front turned
 * into another one in the client, the two near first. */
export interface DryMenu {
  readonly moves: readonly string[]
  readonly transformed: readonly boolean[]
}

/** What the dry mode met. */
export interface DryTargets {
  readonly scenes: ReadonlySet<TargetsScene>
  readonly acts: readonly TargetsAct[]
  readonly menus: readonly DryMenu[]
  /** The ability that the client holds at each pop-up of a foe, by its number. */
  readonly popups: readonly number[]
  readonly log: string
  /** The target plates each of the two moves' screens offers, and those its picks press. */
  readonly offered: Readonly<Record<'meFirst' | 'curse', readonly number[]>>
  readonly aimed: Readonly<Record<'meFirst' | 'curse', readonly number[]>>
  /** Choices that the simulator refused. */
  readonly refused: string[]
  /** Menus whose moves differ from the request's or whose copies differ from the simulator's. */
  readonly mismatches: string[]
}

/** The places of the two moves' users. */
const MOVES = [
  ['meFirst', 0],
  ['curse', 1],
] as const

/** The offered and the pressed plates of the moves of `act` into `into`. */
function addPlates(act: TargetsAct, into: Pick<DryTargets, 'offered' | 'aimed'>): void {
  for (const [scene, at] of MOVES) {
    const place = act.option.game.places[at]
    if (place?.kind !== 'move' || !act.scenes.includes(scene)) continue
    const add = (list: readonly number[], more: readonly number[]) =>
      [...new Set([...list, ...more])].sort()
    const offered = into.offered as Record<string, readonly number[]>
    const aimed = into.aimed as Record<string, readonly number[]>
    offered[scene] = add(offered[scene] ?? [], place.offered)
    const pick = act.option.picks[at]
    if (pick?.kind === 'move') aimed[scene] = add(aimed[scene] ?? [], [pick.target ?? 0])
  }
}

const named = ({ move, pp, maxPp }: HeldMove): string =>
  `${nameOfNumber('move', move) ?? '?'} ${String(pp)}/${String(maxPp)}`

/** Black 2's menu beside the run, which follows the page's blocks. */
class Menus {
  readonly follow = new LiveFollow()
  private readonly menus: FollowedMenu
  private readonly run: TargetsRun
  private readonly numbers: ReplayNumbers
  private fed = 0

  constructor(run: TargetsRun, numbers: ReplayNumbers) {
    this.run = run
    this.numbers = numbers
    this.menus = new FollowedMenu(this.follow, numbers)
  }

  /** The open menu, checked against what the run says it must hold; the scenes go to `scenes`. */
  open(turn: number, scenes: Set<TargetsScene>, mismatches: string[]): DryMenu {
    for (const text of this.run.game.messages.p1.slice(this.fed)) {
      this.follow.receive(LIVE_ROOM, text)
      this.follow.follow(this.numbers)
    }
    this.fed = this.run.game.messages.p1.length
    const model = this.menus.open()
    const { front, clients } = this.run.menu(this.numbers)
    const moves = model.menuAt(0).map(named)
    const asked = front.moves.map(named)
    if (moves.join() !== asked.join()) {
      mismatches.push(`turn ${String(turn)}: the menu holds ${moves.join()}, not ${asked.join()}`)
    }
    const held = clients.map(({ monId }) => ({
      transformed: model.hasTransformed(monId),
      moves: [],
    }))
    const miss = clientsMiss(held, clients)
    if (miss !== undefined) mismatches.push(`turn ${String(turn)}: ${miss}`)
    const met = { moves: moves.join() === asked.join(), copies: miss === undefined }
    for (const scene of menuScenes(clients, met)) scenes.add(scene)
    return { moves, transformed: held.map(({ transformed }) => transformed) }
  }

  /** The ability that the client holds at each pop-up of a foe, in the whole battle's blocks. */
  popups(): number[] {
    const { start } = this.follow
    if (start === undefined) throw new Error('the battle has no start yet')
    const script = buildBattleScript(this.run.game.live.p1.log, 'p1')
    const replay = buildLiveReplay(script, this.numbers, start)
    const { monIds, single } = this.numbers.battle
    const far = new Set(
      start.teams.parties.far.map((_, slot) => monIdOf(monIds, clientOf(single, 'far'), slot)),
    )
    const model = new ClientModel(this.numbers, replay)
    const held: number[] = []
    for (const command of replay.blocks.flatMap(({ commands }) => commands)) {
      const [monId = NaN] = command.args
      if (command.command === 'SC_ABILITY_POPUP_IN' && far.has(monId)) {
        held.push(model.mons.get(monId)?.ability ?? 0)
      }
      model.follow([command])
    }
    return held
  }
}

/** The battle of `seed` played without the emulator. The refusal of RUN and the pop-ups' films
 * count where a step has them, since the game alone shows them; the pop-ups are checked in the
 * client. */
export function dryTargets(numbers: ReplayNumbers, seed: number): DryTargets {
  const run = new TargetsRun(seed)
  const scenes = new Set<TargetsScene>()
  const acts: TargetsAct[] = []
  const menus: DryMenu[] = []
  const plates = { offered: { meFirst: [], curse: [] }, aimed: { meFirst: [], curse: [] } }
  const refused: string[] = []
  const mismatches: string[] = []
  const followed = new Menus(run, numbers)
  for (let act = run.next(); act !== undefined; act = run.next()) {
    menus.push(followed.open(run.turn(), scenes, mismatches))
    acts.push(act)
    addPlates(act, plates)
    if (act.tapRun) scenes.add('runRefused')
    if (!run.send(act.option.choice)) {
      refused.push(act.option.choice)
      break
    }
    if (act.popup !== undefined) scenes.add(act.popup)
    for (const scene of act.scenes) scenes.add(scene)
  }
  const { log } = run.game.live.p1
  const popups = followed.popups()
  return { scenes, acts, menus, popups, log, refused, mismatches, ...plates }
}
