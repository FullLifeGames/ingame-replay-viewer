// The dry mode of the live run of the barred moves (#226, `--bars`): the battle of
// gen5-live-bars-battle.ts played in @pkmn/sim without the emulator. Black 2's menu is followed by
// the commands the backend sends and nothing else (menu-testing.ts), so each refusal the game must
// give is one the menu holds, each pick goes through the page's own answer (liveAnswer), and each
// line of a barred move stands in its turn's log. The specs load it; the live run does not.
import { buildBattleScript } from '../src/script/build.ts'
import { liveAnswer, moveNum, nearParty } from '../src/gen5/live-round.ts'
import type { MenuPick } from '../src/gen5/menu.ts'
import {
  buildLiveReplay,
  type LiveStart,
  liveStart,
  newBlocks,
} from '../src/gen5/backend/live-replay.ts'
import { MenuModel } from '../src/gen5/backend/menu-testing.ts'
import { gen5Move } from '../src/gen5/backend/names.ts'
import type { Gen5Block, ReplayNumbers } from '../src/gen5/backend/replay.ts'
import { setupOf } from '../src/gen5/backend/slots.ts'
import type { BarsAct, BarsScene, Refusal } from './gen5-live-bars-acts.ts'
import { BarsRun, LIVE_ROOM } from './gen5-live-bars-battle.ts'

/** What the menu and Showdown each bar a refused move by. */
export interface Barred {
  readonly menu: string | undefined
  readonly showdown: string | undefined
}

export interface DryRun {
  readonly scenes: ReadonlySet<BarsScene>
  readonly turns: number
  readonly log: string
  readonly refusals: Partial<Record<BarsScene, Barred>>
  readonly cants: Partial<Record<BarsScene, string>>
  /** The menu's bar on the move picked once Disable ended. */
  readonly disabledAfterEnd: string | undefined
  /** The menu's bars at the Struggle. */
  readonly struggle: readonly (string | undefined)[]
  readonly locked: { menu: string | undefined; picked: string; choice: string } | undefined
  /** Picks of the game that the page answers otherwise than the act says. */
  readonly mismatches: string[]
  /** Choices that were to go out but that the simulator refused. */
  readonly refusedPicks: string[]
}

/** Black 2's menu beside the run, fed the battle's blocks as they come. */
class Menu {
  private readonly run: BarsRun
  private readonly numbers: ReplayNumbers
  private start: LiveStart | undefined
  private model: MenuModel | undefined
  private played: readonly Gen5Block[] = []

  constructor(run: BarsRun, numbers: ReplayNumbers) {
    this.run = run
    this.numbers = numbers
  }

  /** Follows the blocks of the log so far, then gives the menu's bar on each move. */
  bars(): Map<number, string | undefined> {
    const { log, request } = this.run.game.live.p1
    const script = buildBattleScript(log, 'p1')
    if (request?.requestType !== 'move') throw new Error('p1 has no move to choose')
    this.start ??= liveStart(script, request, this.numbers, LIVE_ROOM)
    this.model ??= new MenuModel(this.numbers, this.start)
    const added = newBlocks(this.played, buildLiveReplay(script, this.numbers, this.start).blocks)
    this.model.follow(added)
    this.played = [...this.played, ...added]
    return this.model.barsAt(0)
  }

  /** The page's answer to the game's `pick`. */
  answer(pick: MenuPick): string {
    const { log, request } = this.run.game.live.p1
    if (this.start === undefined || request === undefined) throw new Error('no menu yet')
    const { species: held, lockBars } = nearParty(buildBattleScript(log, 'p1'), this.start)
    const setup = setupOf(this.numbers.battle, false)
    const given = liveAnswer(request, [pick], { held, lockBars, setup })
    return 'choice' in given ? (given.choice.split('|')[0] ?? '') : given.reason
  }

  /** What Showdown bars `move` of the near front by, as the simulator records it. */
  showdown(move: string): string | undefined {
    const front = this.run.game.battle.sides[0].active[0]
    const slot = front?.moveSlots.find(({ id }) => moveNum(id) === gen5Move(move))
    return slot?.disabled ? slot.disabledSource : undefined
  }
}

const pickOf = (act: BarsAct): MenuPick =>
  act.option.game.kind === 'switch'
    ? { kind: 'switch', slot: act.option.game.place, place: 0 }
    : { kind: 'move', move: gen5Move(act.picked) }

/** The lines of the log since turn `turn` began. */
const sinceTurn = (log: string, turn: number) => log.slice(log.indexOf(`|turn|${String(turn)}\n`))

/** Acts after which a battle counts as stuck. */
const ACT_LIMIT = 40

interface Gathered {
  readonly scenes: Set<BarsScene>
  readonly refusals: DryRun['refusals']
  readonly cants: DryRun['cants']
  readonly mismatches: string[]
  readonly refusedPicks: string[]
  disabledAfterEnd: string | undefined
  struggle: readonly (string | undefined)[]
  locked: DryRun['locked']
}

/** The refusals of `act`: what the menu and Showdown bar each move by. */
function refuse(run: BarsRun, menu: Menu, refusal: Refusal, gathered: Gathered): void {
  const bar = menu.bars().get(gen5Move(refusal.move))
  if (refusal.by === 'showdown' && run.send(refusal.choice)) {
    gathered.mismatches.push(`Showdown takes ${refusal.move}`)
  }
  gathered.refusals[refusal.scene] = { menu: bar, showdown: menu.showdown(refusal.move) }
  gathered.scenes.add(refusal.scene)
}

/** What the menu holds at the act's own pick. */
function note(menu: Menu, act: BarsAct, gathered: Gathered): void {
  const bars = menu.bars()
  if (act.struggle) gathered.struggle = [...bars.values()]
  if (act.scene === 'disableEnd') gathered.disabledAfterEnd = bars.get(gen5Move(act.picked))
  if (act.scene === 'locked') {
    const answer = menu.answer(pickOf(act))
    gathered.locked = { menu: bars.get(gen5Move('Outrage')), picked: act.picked, choice: answer }
  }
}

/** One act: its refusals, the page's answer to the game's pick, the choice and its turn's line. */
function play(run: BarsRun, menu: Menu, act: BarsAct, gathered: Gathered): void {
  const turn = run.turn()
  menu.bars()
  for (const refusal of act.refusals) refuse(run, menu, refusal, gathered)
  note(menu, act, gathered)
  const answer = menu.answer(pickOf(act))
  if (answer !== act.option.choice) {
    gathered.mismatches.push(`turn ${String(turn)}: ${act.picked} answers ${answer}`)
  }
  if (!run.send(act.option.choice)) gathered.refusedPicks.push(act.option.choice)
  if (act.scene) gathered.scenes.add(act.scene)
  const { cant } = act
  if (cant && sinceTurn(run.game.live.p1.log, turn).includes(`${cant.line}\n`)) {
    gathered.cants[cant.scene] = cant.line
    gathered.scenes.add(cant.scene)
  }
}

/** The battle of `seed` played without the emulator. */
export function dryRun(numbers: ReplayNumbers, seed: number): DryRun {
  const run = new BarsRun(seed)
  const menu = new Menu(run, numbers)
  const gathered: Gathered = {
    scenes: new Set(),
    refusals: {},
    cants: {},
    mismatches: [],
    refusedPicks: [],
    disabledAfterEnd: undefined,
    struggle: [],
    locked: undefined,
  }
  let acts = 0
  for (let act = run.next(); act !== undefined && acts < ACT_LIMIT; act = run.next()) {
    acts += 1
    play(run, menu, act, gathered)
  }
  return { ...gathered, turns: run.turn(), log: run.game.live.p1.log }
}
