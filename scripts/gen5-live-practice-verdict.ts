// What makes a practice run fail or pass (#178, #185): the watch on the Gen 5 page's requests and
// errors, the page that stopped following the battle, the secure context a run over plain HTTP
// must not meet, and the summary at the end. scripts/gen5-live-practice.ts drives it.
import type { Page } from '@playwright/test'

import { playedOnLine, takeBarMisses } from './gen5-live-controls.ts'
import { livePage } from './gen5-live-page.ts'
import { type PracticeCtx, within } from './gen5-live-practice-steps.ts'
import { chanceLine } from './gen5-live-practice-watch.ts'
import { framesIn, miss } from './gen5-live-waits.ts'
import { log } from './gen5-page.ts'
import { isLocalRequest, RequestLog } from './gen5-requests.ts'

/** How long the look for the page's stop may take. */
const LOOK_LIMIT_MS = 60_000

/** The page's line for Showdown once the game told the battle's end. */
export const ENDED = /won\.$|tie\.$/

/** Every scene a whole battle must show; a double adds the first close. */
export const wantedScenes = (double: boolean): string[] => [
  ...(double ? ['firstClose'] : []),
  'turn',
  'fainted',
  'move',
  'switch',
  'reload',
  'closed',
  'lost-closed',
  'crashed',
  'lost-crashed',
  'showdownFirst',
  'winner',
  'storeEmpty',
]

/** Watches the Gen 5 page's requests, each to its own origin and none with a body, and keeps in
 * `errors` what the page throws. */
export function watchPage(p: Page, origin: string, errors: string[]): RequestLog {
  const requests = new RequestLog(false, origin)
  p.on('request', (request) => {
    const body = request.postDataBuffer()
    const url = request.url()
    const fault = requests.seen({ method: request.method(), url, bodyBytes: body?.length })
    if (!isLocalRequest(url, origin)) requests.refuse(url, 'off the page’s origin')
    if (fault !== undefined) log(`FAULT ${fault}`)
  })
  p.on('console', (message) => {
    if (message.type() === 'error') log(`console error: ${message.text()}`)
  })
  p.on('pageerror', (error) => {
    errors.push(error.message)
    log(`pageerror ${error.message}`)
  })
  return requests
}

/** The fault of a run over plain HTTP whose page is a secure context after all. */
export async function secureFault(p: Page, insecure: boolean): Promise<string | undefined> {
  if (!insecure || !(await p.evaluate<boolean>('isSecureContext'))) return undefined
  return 'the page is a secure context, so the run proves nothing about plain HTTP'
}

/** The page's own sentence once it stopped following the battle. */
async function stoppedSentence(p: Page): Promise<string | undefined> {
  const live = livePage(p)
  if ((await live.progress())?.phase !== 'stopped') return undefined
  return (await p.locator('#status').textContent()) ?? ''
}

/** Counts as misses a page that stopped following the battle, and its game when that plays on. */
async function stopFaults(ctx: PracticeCtx, haltedMs: number | undefined): Promise<void> {
  if (ctx.stopped === undefined) return
  miss(ctx, `the page stopped: "${ctx.stopped}"`)
  const frames = await framesIn(ctx.p, haltedMs)
  if (frames > 0) miss(ctx, `the game played ${String(frames)} frames after the page stopped`)
  else log('the game stands still since the page stopped')
}

/** Counts as misses what the page threw, and a page that stopped following the battle. `haltedMs`
 * is how long the look at a stopped page's game takes. */
export async function endFaults(
  ctx: PracticeCtx,
  errors: readonly string[],
  haltedMs?: number,
): Promise<void> {
  const look = within(stoppedSentence(ctx.p), LOOK_LIMIT_MS, 'the look for a stop')
  ctx.stopped = await look.catch((error: unknown) => {
    log(String(error))
    return undefined
  })
  await stopFaults(ctx, haltedMs)
  for (const error of new Set(errors)) miss(ctx, `the page threw: ${error}`)
}

/** A mark of the page's run report. */
interface Mark {
  readonly name: string
  readonly frame: number
}

/** The line on the opening's length, from the marks of the run report. */
export function openingLine(marks: readonly Mark[]): string {
  const at = (name: string) => marks.find((mark) => mark.name === name)?.frame
  const [start, end] = [at('battle-start'), at('action')]
  if (start === undefined || end === undefined) return 'the opening has no frame count'
  return `the opening took ${String(end - start)} frames from battle-start to action`
}

/** What the summary reads beside the context. */
export interface Verdict {
  /** The scenes a whole battle must show. */
  readonly wanted: readonly string[]
  /** What the page threw. */
  readonly errors: readonly string[]
  /** The picks a short run wants; none for a whole battle. */
  readonly turns?: number
}

/** A whole battle's scenes, or a short run's picks; true when none is missing. */
function reached(ctx: PracticeCtx, { wanted, turns }: Verdict): boolean {
  if (turns !== undefined) {
    const stood = ctx.stood ?? 0
    log(`picks of the game in Showdown’s battle: ${String(stood)} of ${String(turns)} wanted`)
    return stood >= turns
  }
  const lacking = wanted.filter((scene) => !ctx.seen.has(scene))
  log(`scenes met: ${[...ctx.seen].join(', ')}; lacking: ${lacking.join(', ') || 'none'}`)
  log(chanceLine(ctx.seen))
  return lacking.length === 0
}

/** The run's summary; 0 when the run reached what it wanted and nothing missed. */
export function summary(ctx: PracticeCtx, verdict: Verdict): number {
  const { menus, keys, taps, parties } = ctx
  log(
    `turns ${String(ctx.battle?.turn() ?? 0)}, menus ${String(menus)}, keys ${String(keys)}, taps ${String(taps)}`,
  )
  log(
    `parties as the request and the backend at ${String(parties.same)} of ${String(parties.checked)} menus`,
  )
  const complete = reached(ctx, verdict)
  log(playedOnLine())
  for (const bar of takeBarMisses()) miss(ctx, bar)
  if (ctx.stopped !== undefined) log(`the page stopped: "${ctx.stopped}"`)
  const { errors } = verdict
  log(`page errors: ${String(errors.length)}${errors.length > 0 ? `: ${errors.join('; ')}` : ''}`)
  log(`misses: ${String(ctx.misses.length)}`)
  return complete && ctx.misses.length === 0 ? 0 : 1
}
