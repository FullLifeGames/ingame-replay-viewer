// The dry mode of the live run of copied moves and the Choice lock (#241, `--transform`): the battle
// of gen5-live-transform-battle.ts played in @pkmn/sim without the emulator, with its own plan or
// `--taunt`'s (#272). At each menu it keeps
// what Black 2's menu holds after the page's commands and writes (menu-testing.ts) beside Showdown's
// request, what the menu and Showdown bar each refused move by, the page's answer to the game's pick
// and the list beside the game. The specs load it; the live run does not.
import { gen5Move, nameOfNumber } from '../src/gen5/backend/names.ts'
import type { ReplayNumbers } from '../src/gen5/backend/replay.ts'
import { liveAnswer, moveNum } from '../src/gen5/live-round.ts'
import type { MenuPick } from '../src/gen5/menu.ts'
import type { HeldMove } from './gen5-live-page.ts'
import type { TransformAct, TransformScene } from './gen5-live-transform-acts.ts'
import {
  type AtMenu,
  type Plan,
  TRANSFORM_PLAN,
  TRANSFORM_SCENES,
  TransformRun,
} from './gen5-live-transform-battle.ts'
import { clientsMiss, type Listed, namesMimic } from './gen5-live-transform-verdict.ts'

/** What the menu and Showdown each bar a refused move by. */
export interface Barred {
  readonly menu: string | undefined
  readonly showdown: string | undefined
}

/** A menu of the run: the moves it holds by name, as `Surf 5/5`, its bar on each, and the list. */
export interface DryMenu {
  readonly moves: readonly string[]
  readonly bars: readonly (string | undefined)[]
  readonly list: Listed
  readonly scenes: readonly string[]
  readonly picked: string
}

export interface DryRun {
  readonly scenes: ReadonlySet<string>
  readonly turns: number
  readonly menus: readonly DryMenu[]
  readonly refusals: Partial<Record<string, Barred>>
  /** Menus whose moves differ from the request's or whose copies differ from the simulator's, and
   * picks that the page answers otherwise. */
  readonly mismatches: string[]
  /** Choices that were to go out but that the simulator refused. */
  readonly refusedPicks: string[]
}

const named = ({ move, pp, maxPp }: HeldMove): string =>
  `${nameOfNumber('move', move) ?? '?'} ${String(pp)}/${String(maxPp)}`

/** What Showdown bars `move` of the near front by, as the simulator records it. */
function showdownBar(run: TransformRun, move: string): string | undefined {
  const front = run.game.battle.sides[0].active[0]
  const slot = front?.moveSlots.find(({ id }) => moveNum(id) === gen5Move(move))
  return slot?.disabled ? slot.disabledSource : undefined
}

/** The page's answer to the game's `pick`, without the request's ID. */
function answer(numbers: ReplayNumbers, { follow }: AtMenu, act: TransformAct): string {
  const { request } = follow.battle
  if (request === undefined) throw new Error('no menu yet')
  const { game } = act.option
  const pick: MenuPick =
    game.kind === 'switch'
      ? { kind: 'switch', slot: game.place, place: 0 }
      : { kind: 'move', move: gen5Move(act.picked) }
  const given = liveAnswer(request, [pick], follow.side(numbers))
  return 'choice' in given ? (given.choice.split('|')[0] ?? '') : given.reason
}

/** Why the model's copies are not the simulator's at `at`; undefined where they are. */
function modelMiss({ model, clients }: AtMenu): string | undefined {
  const held = clients.map(({ monId }) => ({
    transformed: model.hasTransformed(monId),
    moves: model.ownOf(monId).map(({ move }) => move),
  }))
  return clientsMiss(held, clients)
}

/** What the menu and Showdown bar each of `act`'s refused moves by, into `into`. */
function refuse(
  run: TransformRun,
  at: AtMenu,
  act: TransformAct,
  into: { readonly refusals: DryRun['refusals']; readonly scenes: Set<string> },
): void {
  for (const { move, scene } of act.refusals) {
    const bar = at.model.barsAt(0).get(gen5Move(move))
    into.refusals[scene] = { menu: bar, showdown: showdownBar(run, move) }
    into.scenes.add(scene)
  }
}

/** Acts after which a battle counts as stuck. */
const ACT_LIMIT = 40

/** The battle of `seed` played without the emulator. */
export function dryRun(numbers: ReplayNumbers, seed: number, plan: Plan = TRANSFORM_PLAN): DryRun {
  const run = new TransformRun(seed, plan)
  const scenes = new Set<string>()
  const menus: DryMenu[] = []
  const refusals: DryRun['refusals'] = {}
  const mismatches: string[] = []
  const refusedPicks: string[] = []
  for (let act = run.next(); act !== undefined && menus.length < ACT_LIMIT; act = run.next()) {
    const at = run.menu(numbers)
    const turn = `turn ${String(run.turn())}`
    const moves = at.model.menuAt(0).map(named)
    const asked = at.front.moves.map(named)
    if (moves.join() !== asked.join()) {
      mismatches.push(`${turn}: the menu holds ${moves.join()}, the request ${asked.join()}`)
    }
    const copies = modelMiss(at)
    if (copies !== undefined) mismatches.push(`${turn}: ${copies}`)
    const bars = [...at.model.barsAt(0).values()]
    refuse(run, at, act, { refusals, scenes })
    const given = answer(numbers, at, act)
    if (given !== act.option.choice) mismatches.push(`${turn}: ${act.picked} answers ${given}`)
    if (!run.send(act.option.choice)) refusedPicks.push(act.option.choice)
    for (const scene of act.scenes) scenes.add(scene)
    if (namesMimic(at.list)) scenes.add('list')
    menus.push({ moves, bars, list: at.list, scenes: act.scenes, picked: act.picked })
  }
  return { scenes, turns: run.turn(), menus, refusals, mismatches, refusedPicks }
}

/** The bar that each refusal of the run must come from. */
export const EXPECTED_BARS: Partial<Record<TransformScene, string>> = {
  taunt: 'Taunt',
  encore: 'Encore',
  disable: 'Disable',
  torment: 'Torment',
  choice: 'Choice',
  choiceStill: 'Choice',
  choiceRoom: 'Choice',
}

/** Whether each refusal of `run` is the expected bar's in the menu, and Showdown bars it too. */
const barred = ({ refusals }: DryRun): boolean =>
  Object.entries(EXPECTED_BARS).every(([scene, bar]) => {
    const found = refusals[scene as TransformScene]
    return found?.menu === bar && found.showdown !== undefined
  })

/** The first seed from `from` whose battle holds every scene within `turns`. */
export function seedWithEveryScene(
  numbers: ReplayNumbers,
  from: number,
  turns: number,
  { tries = 500 } = {},
): number | undefined {
  for (let seed = from; seed < from + tries; seed += 1) {
    try {
      const run = dryRun(numbers, seed)
      const clean = run.mismatches.length === 0 && run.refusedPicks.length === 0
      const every = TRANSFORM_SCENES.every((scene) => run.scenes.has(scene))
      if (clean && every && barred(run) && run.turns <= turns) return seed
    } catch {
      // A battle that breaks a step, as on a lost speed tie, is no seed.
    }
  }
  return undefined
}
