// The dump pick of both Gen 3 pages: the work on the newest file the visitor picked, which Start
// waits for, and whether it is done (#129). A pick that a newer one replaced counts for nothing
// when it settles, even when it fails after the game began (#165): its refusal writes no line over
// the newer pick's or the running game's.
import { newest } from './replay-choice'

export function dumpPicks<T>(work: (dump: Blob) => Promise<T>) {
  const picks = newest<T>(false)
  let ready = false
  return {
    /** The pick's result, or `undefined` once a newer pick replaced it; the newest one's refusal. */
    pick: async (dump: Blob): Promise<T | undefined> => {
      ready = false
      const done = await picks.pick(work(dump))
      if (done !== undefined) ready = true
      return done
    },
    /** The newest pick's work, for Start, which rejects with its refusal; none before a pick. */
    get: () => picks.get(),
    /** True once the newest pick is done. */
    ready: () => ready,
  }
}
