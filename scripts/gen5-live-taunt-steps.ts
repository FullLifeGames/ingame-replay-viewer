// The frames of the two refusals of the live run of Taunt's words (#272, `--taunt`), read once the
// second stands. gen5-live-transform-steps.ts calls it.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { type BaseCtx, met } from './gen5-live-steps.ts'
import { wordsFault } from './gen5-live-taunt-verdict.ts'
import { miss } from './gen5-live-waits.ts'
import { log } from './gen5-page.ts'

/** The last frame of a refusal's line, which `gameRefused` took (printShots). */
function lastFrame({ frames }: BaseCtx, scene: string): Buffer | undefined {
  const file = join(frames, `${scene}-refusal-4.png`)
  return existsSync(file) ? readFileSync(file) : undefined
}

/** Meets `scene` where the refusals `first` and `second` stand in different words. */
export function wordsRound(ctx: BaseCtx, [first, second, scene]: readonly string[]): void {
  if (first === undefined || second === undefined || scene === undefined) return
  const fault = wordsFault(lastFrame(ctx, first), lastFrame(ctx, second))
  if (fault === undefined) {
    log(`${scene}: ${first} and ${second} stand in different words`)
    met(ctx, scene)
  } else miss(ctx, `${scene}: ${fault}`)
}
