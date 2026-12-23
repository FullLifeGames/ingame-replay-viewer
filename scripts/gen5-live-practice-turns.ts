// The practice run's short form (#185, `--turns`): the game picks at each menu until that many
// picks stand in Showdown's battle and the game has played them, with none of the tab's scenes, and
// frames of the opening in place of the chance scenes' watch. scripts/gen5-live-practice.ts drives
// it.
import { RELAY_KEYS, type SentValue } from '../src/live/relay.ts'
import { livePage, shot } from './gen5-live-page.ts'
import { type OpenMenu, type PracticeCtx, stored } from './gen5-live-practice-steps.ts'
import type { ChanceWatch } from './gen5-live-practice-watch.ts'
import { LOOK_MS, miss, pause } from './gen5-live-waits.ts'
import { log } from './gen5-page.ts'

/** How long Showdown may take to ask its next request after a pick. */
const STAND_MS = 120_000
/** A frame of the opening every this many game frames. */
const OPENING_EVERY = 150

/** The watch of a short run: frames of the game up to the first menu. */
export function openingWatch(ctx: PracticeCtx): ChanceWatch {
  let last = 0
  let shots = 0
  return {
    round: async () => {
      if (ctx.menus > 0) return
      const frame = await livePage(ctx.p).frames()
      if (frame - last < OPENING_EVERY) return
      last = frame
      shots += 1
      await shot(ctx.p, ctx.frames, `opening-${String(shots).padStart(2, '0')}`)
    },
    menu: () => undefined,
  }
}

/** A pick of the game: the menu it answered, the press the page handed out, and the battle's turn
 * and refused choices before it. */
export interface Pick {
  readonly open: OpenMenu
  readonly press: number
  readonly turn: number
  readonly errors: number
}

/** The choices Showdown refused, as the add-on's stored messages hold them. */
function refusals(ctx: PracticeCtx): number {
  const lines = ctx.module.storedMessages(ctx.tabs.store).join('\n').split('\n')
  return lines.filter((line) => /^\|error\|\[\w+ choice\]/.test(line)).length
}

/** The add-on's answer to the press of `pick`; none while it has not answered. */
function answerTo(ctx: PracticeCtx, { press }: Pick): SentValue | undefined {
  const sent = ctx.tabs.store.get(RELAY_KEYS.sent) as SentValue | undefined
  return sent?.press === press ? sent : undefined
}

/** Whether the add-on or Showdown refused `pick`. */
const refused = (ctx: PracticeCtx, pick: Pick) =>
  answerTo(ctx, pick)?.refused !== undefined || refusals(ctx) > pick.errors

/** Whether the add-on sent `pick` and Showdown went on: to a later turn, or to a Pokemon to send
 * in; a battle that ended on the pick counts too. */
function wentOn(ctx: PracticeCtx, pick: Pick): boolean {
  const request = stored(ctx)?.request
  if (ctx.battle?.ended() === true) return true
  if (answerTo(ctx, pick) === undefined || request === undefined) return false
  if (request.rqid === pick.open.rqid) return false
  return request.requestType === 'switch' || (ctx.battle?.turn() ?? 0) > pick.turn
}

/** Whether `pick` stands in Showdown's battle. False once it was refused or the page stopped, or
 * after `ms`. */
export async function stands(ctx: PracticeCtx, pick: Pick, ms: number): Promise<boolean> {
  const until = Date.now() + ms
  for (;;) {
    if ((await livePage(ctx.p).progress())?.phase === 'stopped' || refused(ctx, pick)) return false
    if (wentOn(ctx, pick)) return true
    if (Date.now() >= until) return false
    await pause(LOOK_MS)
  }
}

/** What a short run does at the battle: wait for a menu, pick in it (giving the press), look once
 * the pick stood, and play a battle that ended to its end. */
export interface ShortActs {
  readonly next: () => Promise<OpenMenu | 'end'>
  readonly play: (open: OpenMenu) => Promise<number>
  readonly after?: (open: OpenMenu) => Promise<void>
  readonly ended: () => Promise<void>
}

/** Plays menus until `turns` picks stand in Showdown's battle, then waits until the game has
 * played what the last one led to: its next menu, or the battle's end. Throws at a pick that does
 * not stand, and misses a battle that ends before the picks. */
export async function playShort(
  ctx: PracticeCtx,
  turns: number,
  { next, play, after, ended }: ShortActs,
  ms = STAND_MS,
): Promise<void> {
  ctx.stood = 0
  while (ctx.stood < turns) {
    const open = await next()
    if (open === 'end') {
      miss(ctx, `the battle ended after ${String(ctx.stood)} of ${String(turns)} picks`)
      return
    }
    const before = { open, turn: ctx.battle?.turn() ?? 0, errors: refusals(ctx) }
    const pick = { ...before, press: await play(open) }
    if (!(await stands(ctx, pick, ms)))
      throw new Error(`${open.name}: the pick did not stand in Showdown's battle`)
    ctx.stood += 1
    log(
      `${open.name}: the pick stands in Showdown's battle (${String(ctx.stood)} of ${String(turns)})`,
    )
    await after?.(open)
  }
  if ((await next()) === 'end') await ended()
}
