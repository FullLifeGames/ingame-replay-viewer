// The end of the battle (plan §6, D8): the win or tie line, then END, the stream's last op. A line
// of the simulator's own, such as a forfeit, prints as it reads. The result and its END come last
// whatever the log holds after them, such as a hit count or a message (#163): they wait for the
// close of the stream.
import { nameTrainer } from '../text/names'
import { simulatorMessage, tie as tieLine, won } from '../text/phrases-field'
import type { Context, EventOf } from './context'

export function message({ text, line }: EventOf<'message'>, ctx: Context): void {
  ctx.print(line, simulatorMessage(text))
}

/** A winner the intro did not name gets the name as the log gives it and an unknown outcome. */
export function win({ side, name, line }: EventOf<'win'>, ctx: Context): void {
  const winner = side === undefined ? nameTrainer(name) : { text: ctx.player(side).text }
  const outcome = side === undefined ? 'unknown' : side === 'near' ? 'nearWon' : 'farWon'
  ctx.result = () => {
    ctx.print(line, { ...winner, text: won(winner.text) })
    ctx.emit(line, { op: 'end', outcome })
  }
}

export function tie({ line }: EventOf<'tie'>, ctx: Context): void {
  ctx.result = () => {
    ctx.print(line, tieLine())
    ctx.emit(line, { op: 'end', outcome: 'tie' })
  }
}

/**
 * The result and its END, or for a log without a result an END of unknown outcome on its last line.
 * A live battle's log with no result goes on, so it gets no END (#192, D8).
 */
export function closeStream(ctx: Context): void {
  if (ctx.result !== undefined) {
    ctx.result()
    return
  }
  if (ctx.options.live === true) return
  const lines = [...ctx.script.events, ...ctx.script.dropped].map(({ line }) => line)
  ctx.emit(Math.max(0, ...lines), { op: 'end', outcome: 'unknown' })
}
