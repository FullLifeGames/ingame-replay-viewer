// A menu of a double in the run through the add-on (scripts/live-emerald-practice.ts, #251): the
// status line names the Pokémon that is asked, the run's keys make its pick, and what must follow is
// the other Pokémon's menu, the one answer for both, or the same menu again for a pick with no
// answer. Its frames carry the menu's side, `left` or `right`.
import type { Protocol } from '@pkmn/protocol'

import { playFrames, pressMenu } from '../e2e/live-emerald-keys.ts'
import { pause } from './gen5-live-waits.ts'
import { log } from './gen5-page.ts'
import {
  ANSWER_MS,
  type DoubleRun,
  gimmickLabel,
  gimmickShots,
  handedOut,
  LOOK_MS,
  lookAt,
  menuAgain,
  note,
  opensAgain,
  requestOf,
  type RunCtx,
  shotOnce,
} from './live-emerald-practice-menus.ts'
import type * as Picks from './live-emerald-practice-picks.ts'
import type { Scene } from './live-emerald-practice-verdict.ts'
import type { PageMenu } from './live-emerald-practice-watch.ts'
import { KEY_TIMING } from './wasm-run-choose-keys.ts'

/** Waits for the status line that asks for `name`. */
async function asksFor({ p }: RunCtx, name: string): Promise<void> {
  const until = Date.now() + ANSWER_MS
  for (;;) {
    const line = (await p.locator('#status').textContent()) ?? ''
    if (line.includes(`for ${name}.`)) return
    if (Date.now() > until) throw new Error(`no line asks for ${name}; the page says "${line}"`)
    await pause(LOOK_MS)
  }
}

/** A format that brings part of the team lists the brought Pokémon alone; the first menu writes
 * the list down, which the game's party list shows in the same order. */
function checkBrought(ctx: RunCtx, { brought }: DoubleRun, request: Protocol.Request): void {
  const listed = request.side?.pokemon.map(({ name }) => name) ?? []
  if (ctx.menus === 0) log(`the request lists ${listed.join(', ')}`)
  if (brought === undefined || listed.length === brought) return
  throw new Error(`the request lists ${listed.join(', ')}, not ${String(brought)} brought`)
}

/** Whether both places of the request's forced switch send a Pokémon in. */
const forcedTwo = (request: Protocol.Request): boolean =>
  request.requestType === 'switch' && request.forceSwitch.filter(Boolean).length === 2

const SCENE_OF: Record<Picks.DoubleAct['kind'], Scene> = {
  move: 'move',
  switch: 'switch',
  forced: 'forced',
  revive: 'forced',
  bag: 'bag',
  locked: 'locked',
  back: 'back',
}

/** What must follow the keys: a line and the same menu, the choice, or the next menu. */
async function follows(ctx: RunCtx, before: number, menu: PageMenu, act: Picks.DoubleAct) {
  const { kind, choice } = act
  if (kind === 'bag' || kind === 'locked')
    await opensAgain(ctx, before, menu, `${kind}-${act.name}`)
  else if (choice === undefined) await menuAgain(ctx, before, menu)
  else await handedOut(ctx, before, choice)
}

/** Plays the open menu of a double. */
export async function playDoubleMenu(
  ctx: RunCtx,
  double: DoubleRun,
  menu: PageMenu,
): Promise<void> {
  const { request, log: lines } = await requestOf(ctx, menu.rqid)
  checkBrought(ctx, double, request)
  const act = double.act(request, lines)
  const side = act.place === 0 ? 'left' : 'right'
  ctx.menus += 1
  const name = `turn ${String(ctx.turn)}, menu ${String(menu.number)}: ${side} ${act.name} ${act.kind}`
  await asksFor(ctx, act.name)
  const before = (await lookAt(ctx.p)).choices.length
  await playFrames(ctx.p, KEY_TIMING.screen)
  const label = forcedTwo(request) ? 'forced-two' : (gimmickLabel(act.keys) ?? act.kind)
  await pressMenu(ctx.p, act.keys, (shot) => shotOnce(ctx, `${label}-${side}-${shot}`))
  log(`${name} ${act.choice ?? 'with nothing sent'}`)
  try {
    await follows(ctx, before, menu, act)
  } catch (error) {
    throw new Error(`${name}: ${(error as Error).message}`, { cause: error })
  }
  note(ctx, SCENE_OF[act.kind])
  if (forcedTwo(request)) note(ctx, 'forced two')
  await gimmickShots(ctx, act.keys)
}
